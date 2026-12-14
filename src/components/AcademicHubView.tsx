import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Send,
  ThumbsUp,
  Award,
  Zap,
  CheckCircle2,
  Repeat,
  X,
  Heart,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { DoubtAnswer, DoubtItem, MatchedSenior, ThankYouReward, UserProfile } from '../types.ts';
import { CertificateCard } from './CertificateCard.tsx';

interface AcademicHubViewProps {
  user: UserProfile;
  onUserRefresh: () => void;
}

type HubTab =
  | 'ask'
  | 'my_doubts'
  | 'doubts_for_me'
  | 'saved'
  | 'study_tips'
  | 'skill_swap';

const BADGE_OPTIONS = [
  { type: 'Helpful Senior', points: 25, desc: 'Kind, clear guidance' },
  { type: 'Quick Responder', points: 35, desc: 'Fast & timely help' },
  { type: 'Doubt Solver', points: 30, desc: 'Complete solution' },
  { type: 'Concept Clarifier', points: 25, desc: 'Made fundamentals click' },
] as const;

export const AcademicHubView: React.FC<AcademicHubViewProps> = ({ user, onUserRefresh }) => {
  const [tab, setTab] = useState<HubTab>(user.role === 'senior' ? 'doubts_for_me' : 'ask');
  const [doubts, setDoubts] = useState<DoubtItem[]>([]);
  const [savedAnswers, setSavedAnswers] = useState<Array<Record<string, unknown>>>([]);
  const [tips, setTips] = useState<Array<Record<string, unknown>>>([]);
  const [swaps, setSwaps] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  // Ask a doubt form
  const [subject, setSubject] = useState('');
  const [semester, setSemester] = useState(user.semester || 'Semester 1');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [scope, setScope] = useState<'all_colleges' | 'my_college'>('all_colleges');

  // Answer draft per doubt
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  // Thank-You Reward modal
  const [rewardTarget, setRewardTarget] = useState<{
    doubt: DoubtItem;
    answer: DoubtAnswer;
  } | null>(null);
  const [badgeType, setBadgeType] = useState<
    'Helpful Senior' | 'Quick Responder' | 'Doubt Solver' | 'Concept Clarifier'
  >('Quick Responder');
  const [includeCertificate, setIncludeCertificate] = useState(true);
  const [thankNote, setThankNote] = useState('');

  // Auto-answer typing animation state keyed by doubt id
  const [typingDoubts, setTypingDoubts] = useState<Record<string, MatchedSenior>>({});
  const [submittingDoubt, setSubmittingDoubt] = useState(false);
  const [thankingAnswerId, setThankingAnswerId] = useState<string | null>(null);
  const [viewingCertificate, setViewingCertificate] = useState<ThankYouReward | null>(null);

  const activeTabRef = useRef<HubTab>(tab);
  useEffect(() => {
    activeTabRef.current = tab;
  }, [tab]);

  // Study tip form
  const [tipSubject, setTipSubject] = useState('');
  const [tipTitle, setTipTitle] = useState('');
  const [tipContent, setTipContent] = useState('');

  // Skill swap form
  const [offerSkill, setOfferSkill] = useState('');
  const [wantSkill, setWantSkill] = useState('');
  const [swapDesc, setSwapDesc] = useState('');

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadTabData = async (
    targetTab: HubTab = activeTabRef.current,
    options: { silent?: boolean; preserveStatus?: boolean } = {}
  ) => {
    if (!options.silent) setLoading(true);
    if (!options.preserveStatus) setError('');
    try {
      if (targetTab === 'ask' || targetTab === 'my_doubts' || targetTab === 'doubts_for_me') {
        const apiTab = targetTab === 'ask' ? 'all' : targetTab;
        const res = await apiRequest<{ doubts: DoubtItem[] }>(`/doubts?tab=${apiTab}`);
        setDoubts(res.doubts);
      } else if (targetTab === 'saved') {
        const res = await apiRequest<{ savedAnswers: Array<Record<string, unknown>> }>('/saved-answers');
        setSavedAnswers(res.savedAnswers);
      } else if (targetTab === 'study_tips') {
        const res = await apiRequest<{ tips: Array<Record<string, unknown>> }>('/study-tips');
        setTips(res.tips);
      } else if (targetTab === 'skill_swap') {
        const res = await apiRequest<{ swaps: Array<Record<string, unknown>> }>('/skill-swaps');
        setSwaps(res.swaps);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Academic Hub.');
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  const loadCurrentTab = () => loadTabData(activeTabRef.current);

  useEffect(() => {
    loadTabData(tab, { preserveStatus: true });
  }, [tab]);

  const triggerAutoAnswer = async (doubtId: string, senior: MatchedSenior) => {
    const startedAt = Date.now();
    try {
      const res = await apiRequest<{ matchedSenior?: MatchedSenior }>(`/doubts/${doubtId}/auto-answer`, {
        method: 'POST',
      });
      const resolvedSenior = res.matchedSenior || senior;
      const elapsed = Date.now() - startedAt;
      const minTypingDelayMs = 5000;
      if (elapsed < minTypingDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, minTypingDelayMs - elapsed));
      }
      setError('');
      setNotice(
        `${resolvedSenior.fullName} (${resolvedSenior.academicYear}, ${resolvedSenior.department}) answered your doubt!`
      );
    } catch (err) {
      setNotice('');
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate automatic senior answer right now. Click Get Senior Answer to retry.'
      );
    } finally {
      setTypingDoubts((prev) => {
        const next = { ...prev };
        delete next[doubtId];
        return next;
      });
      await loadTabData(activeTabRef.current, { silent: true, preserveStatus: true });
    }
  };

  const handleAskDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmittingDoubt(true);
    try {
      const skills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiRequest<{ doubt: DoubtItem; matchedSenior: MatchedSenior | null }>('/doubts', {
        method: 'POST',
        body: JSON.stringify({ subject, semester, title, body, skills, scope }),
      });

      const optimisticDoubt: DoubtItem = {
        ...res.doubt,
        author_name: user.fullName,
        author_role: user.role,
        author_college: user.collegeName,
        author_dept: user.department,
        author_verified: user.verificationStatus,
        skills,
        answers: [],
      };
      setDoubts((prev) => [optimisticDoubt, ...prev.filter((d) => d.id !== optimisticDoubt.id)]);

      setSubject('');
      setTitle('');
      setBody('');
      setSkillsText('');

      if (res.matchedSenior && res.doubt?.id) {
        setTypingDoubts((prev) => ({ ...prev, [res.doubt.id]: res.matchedSenior! }));
        setNotice(
          `Matched with ${res.matchedSenior.fullName} (${res.matchedSenior.academicYear}, ${res.matchedSenior.department}). Typing an answer...`
        );
        void triggerAutoAnswer(res.doubt.id, res.matchedSenior);
      } else {
        setNotice('Your doubt is live!');
      }

      if (tab === 'my_doubts') {
        await loadTabData('my_doubts', { silent: true, preserveStatus: true });
      } else {
        setTab('my_doubts');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post doubt.');
    } finally {
      setSubmittingDoubt(false);
    }
  };

  const handlePostAnswer = async (doubtId: string) => {
    const text = (answerDrafts[doubtId] || '').trim();
    if (text.length < 5) {
      setError('Please write an answer of at least 5 characters.');
      return;
    }
    setError('');
    try {
      await apiRequest(`/doubts/${doubtId}/answers`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      setAnswerDrafts((prev) => ({ ...prev, [doubtId]: '' }));
      setNotice('Answer posted! If the junior marks it helpful, you can receive a Thank-You reward.');
      loadCurrentTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post answer.');
    }
  };

  const handleToggleSave = async (answerId: string) => {
    await apiRequest(`/answers/${answerId}/save`, { method: 'POST' });
    loadCurrentTab();
  };

  const handleQuickThanks = async (ans: DoubtAnswer) => {
    setError('');
    setThankingAnswerId(ans.id);
    try {
      await apiRequest('/rewards/thank-you', {
        method: 'POST',
        body: JSON.stringify({
          answerId: ans.id,
          badgeType: 'Helpful Senior',
          includeCertificate: false,
          thankNote: '',
        }),
      });
      setNotice(`Thanked ${ans.author_name}! Their thank-you count has been updated.`);
      await loadCurrentTab();
      onUserRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send thanks.');
    } finally {
      setThankingAnswerId(null);
    }
  };

  const handleSendThankYou = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewardTarget) return;
    setError('');
    try {
      const res = await apiRequest<{ reward: ThankYouReward }>('/rewards/thank-you', {
        method: 'POST',
        body: JSON.stringify({
          answerId: rewardTarget.answer.id,
          badgeType,
          includeCertificate,
          thankNote,
        }),
      });
      setRewardTarget(null);
      setThankNote('');
      setNotice('Thank-You reward & voluntary e-certificate sent!');
      if (res.reward && res.reward.include_certificate) {
        setViewingCertificate(res.reward);
      }
      await loadCurrentTab();
      onUserRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reward.');
    }
  };

  const handleCreateTip = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/study-tips', {
        method: 'POST',
        body: JSON.stringify({ subject: tipSubject, semester, title: tipTitle, content: tipContent }),
      });
      setTipSubject('');
      setTipTitle('');
      setTipContent('');
      setNotice('Study tip published.');
      loadCurrentTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post tip.');
    }
  };

  const handleVoteTip = async (tipId: string) => {
    await apiRequest(`/study-tips/${tipId}/helpful`, { method: 'POST' });
    loadCurrentTab();
  };

  const handleCreateSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/skill-swaps', {
        method: 'POST',
        body: JSON.stringify({ offerSkill, wantSkill, description: swapDesc }),
      });
      setOfferSkill('');
      setWantSkill('');
      setSwapDesc('');
      setNotice('Skill swap posted.');
      loadCurrentTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create skill swap.');
    }
  };

  const handleMatchSwap = async (swapId: string) => {
    try {
      await apiRequest(`/skill-swaps/${swapId}/match`, { method: 'POST' });
      setNotice('Matched! You can now message them in Senior Connect.');
      loadCurrentTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not match.');
    }
  };

  const renderDoubtCard = (d: DoubtItem) => (
    <article key={d.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">
            {d.subject}
            {d.semester ? ` · ${d.semester}` : ''}
            {d.author_college ? ` · ${d.author_college}` : ''}
            {' · '}
            <span className="tabular-nums">{new Date(d.created_at).toLocaleDateString()}</span>
          </p>
          <h3 className="font-display text-lg font-bold text-slate-900 mt-1">{d.title}</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Asked by {d.author_name} ({d.author_role})
          </p>
        </div>
        <span
          className={`text-xs font-semibold capitalize ${
            d.status === 'resolved'
              ? 'text-teal-700'
              : d.status === 'answered'
                ? 'text-blue-700'
                : 'text-amber-700'
          }`}
        >
          {d.status}
        </span>
      </div>

      <p className="text-sm text-slate-700 whitespace-pre-wrap">{d.body}</p>

      {d.skills.length > 0 && (
        <p className="text-xs text-slate-500">Topics: {d.skills.join(' · ')}</p>
      )}

      {/* Answers */}
      <div className="pt-4 border-t border-slate-100 space-y-4">
        {d.answers.length === 0 && typingDoubts[d.id] ? (
          <div className="p-4 rounded-lg border border-blue-200 bg-blue-50/50 flex items-center gap-3">
            <div className="flex items-center gap-1" aria-hidden="true">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce [animation-delay:-0.3s]" />
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce [animation-delay:-0.15s]" />
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce" />
            </div>
            <div className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900">{typingDoubts[d.id].fullName}</span>
              {' · '}
              <span>
                {typingDoubts[d.id].academicYear}, {typingDoubts[d.id].department}
              </span>
              {' · '}
              <span className="text-blue-700 font-medium">Typing...</span>
            </div>
          </div>
        ) : d.answers.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Waiting for a senior mentor response...
            </p>
            {d.author_id === user.id && (
              <button
                type="button"
                onClick={() => {
                  const placeholderSenior: MatchedSenior = {
                    id: 'senior',
                    fullName: 'Senior Mentor',
                    academicYear: '3rd Year',
                    department: d.subject || 'Engineering',
                    collegeName: '',
                    skills: d.skills || [],
                    thankYouCount: 0,
                    badges: ['Helpful Senior'],
                  };
                  setTypingDoubts((prev) => ({ ...prev, [d.id]: placeholderSenior }));
                  void triggerAutoAnswer(d.id, placeholderSenior);
                }}
                className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold"
              >
                Get Senior Answer
              </button>
            )}
          </div>
        ) : (
          d.answers.map((ans) => (
            <div
              key={ans.id}
              className={`p-4 rounded-lg border ${
                ans.isAccepted ? 'bg-teal-50/40 border-teal-200' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="font-semibold text-slate-900">{ans.author_name}</span>
                  {ans.author_year && <span>· {ans.author_year}</span>}
                  {ans.author_dept && <span>· {ans.author_dept}</span>}
                  {!ans.author_year && !ans.author_dept && (
                    <span className="capitalize">· {ans.author_role}</span>
                  )}
                  {ans.author_college && <span>· {ans.author_college}</span>}
                  {ans.author_badges?.includes('Helpful Senior') && (
                    <span className="text-teal-700 font-semibold">· Helpful Senior</span>
                  )}
                  {typeof ans.author_thank_you_count === 'number' && (
                    <span className="text-amber-700 font-medium tabular-nums">
                      · {ans.author_thank_you_count} thanks
                    </span>
                  )}
                  <span>·</span>
                  <span className="tabular-nums">
                    answered in {ans.response_minutes} min
                  </span>
                  {ans.response_minutes <= 30 && (
                    <span className="ml-1 text-amber-700 font-medium inline-flex items-center gap-0.5">
                      <Zap className="w-3 h-3" /> Fast reply
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleSave(ans.id)}
                  className={`flex items-center gap-1 font-semibold ${
                    ans.isSaved ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {ans.isSaved ? 'Saved' : 'Save'}
                </button>
              </div>

              <p className="text-sm text-slate-800 mt-2 whitespace-pre-wrap">{ans.body}</p>

              {/* Say Thanks + Voluntary Thank-You Certificate CTA */}
              {ans.reward ? (
                <div className="mt-3 pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-teal-800 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>
                      Thanked: {ans.reward.badge_type} (+{ans.reward.points_awarded} pts)
                      {ans.reward.include_certificate ? ` · Cert ${ans.reward.certificate_code}` : ''}
                    </span>
                    {ans.reward.thank_note && (
                      <span className="text-slate-600 italic font-normal">
                        &ldquo;{ans.reward.thank_note}&rdquo;
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {ans.reward.include_certificate ? (
                      <button
                        type="button"
                        onClick={() => setViewingCertificate(ans.reward)}
                        className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold flex items-center gap-1"
                      >
                        <Award className="w-3.5 h-3.5" />
                        View Certificate
                      </button>
                    ) : (
                      d.author_id === user.id &&
                      ans.author_id !== user.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setBadgeType('Quick Responder');
                            setIncludeCertificate(true);
                            setRewardTarget({ doubt: d, answer: ans });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Award className="w-3.5 h-3.5" />
                          Send Thank-You Certificate
                        </button>
                      )
                    )}
                  </div>
                </div>
              ) : (
                d.author_id === user.id &&
                ans.author_id !== user.id && (
                  <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      Found this helpful? Appreciate {ans.author_name} voluntarily.
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={thankingAnswerId === ans.id}
                        onClick={() => handleQuickThanks(ans)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Heart className="w-3.5 h-3.5 text-amber-600" />
                        {thankingAnswerId === ans.id ? 'Thanking...' : 'Say Thanks'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBadgeType('Quick Responder');
                          setIncludeCertificate(true);
                          setRewardTarget({ doubt: d, answer: ans });
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Award className="w-3.5 h-3.5" />
                        Send Thank-You Certificate
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          ))
        )}

        {/* Answer composer */}
        {d.author_id !== user.id && (
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              value={answerDrafts[d.id] || ''}
              onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [d.id]: e.target.value }))}
              placeholder="Write a clear explanation or quick tip..."
              className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="button"
              onClick={() => handlePostAnswer(d.id)}
              className="h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
            >
              <Send className="w-3.5 h-3.5" /> Post Answer
            </button>
          </div>
        )}
      </div>
    </article>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Academic Hub</h1>
          <p className="text-sm text-slate-600">
            Ask doubts, receive quick senior answers with voluntary thank-you certificates, save notes, and swap skills.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              ['ask', 'Ask a Doubt'],
              ['my_doubts', 'My Doubts'],
              ['doubts_for_me', 'Doubts for Me'],
              ['saved', 'Saved Answers'],
              ['study_tips', 'Study Tips'],
              ['skill_swap', 'Skill Swap'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-xs font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* ASK A DOUBT + ALL OPEN DOUBTS */}
      {tab === 'ask' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAskDoubt}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">Ask a Doubt</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. C Programming"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Semester</label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {[
                    'Semester 1',
                    'Semester 2',
                    'Semester 3',
                    'Semester 4',
                    'Semester 5',
                    'Semester 6',
                    'Semester 7',
                    'Semester 8',
                  ].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Question Title</label>
              <input
                type="text"
                required
                minLength={5}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Summarize what you are stuck on"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Share what you tried so seniors can give a quick, accurate answer..."
                className="w-full p-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Topic Tags</label>
                <input
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="Python, Maths, VLSI"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Visibility</label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as 'all_colleges' | 'my_college')}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="all_colleges">All Colleges</option>
                  <option value="my_college">My College Only</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingDoubt}
              className="w-full h-11 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold"
            >
              {submittingDoubt ? 'Posting...' : 'Post Doubt'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Recent Campus &amp; Inter-College Doubts</h2>
            {loading && doubts.length === 0 ? (
              <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ) : doubts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                No doubts posted yet. Ask the first question on the left!
              </div>
            ) : (
              doubts.map(renderDoubtCard)
            )}
          </div>
        </div>
      )}

      {/* MY DOUBTS / DOUBTS FOR ME */}
      {(tab === 'my_doubts' || tab === 'doubts_for_me') && (() => {
        const visibleDoubts =
          tab === 'my_doubts' ? doubts.filter((d) => d.author_id === user.id) : doubts;
        return (
          <div className="space-y-4">
            {loading && visibleDoubts.length === 0 ? (
              <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ) : visibleDoubts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                {tab === 'my_doubts'
                  ? 'You have not asked any doubts yet.'
                  : 'No open doubts matched right now. Check Ask a Doubt to view all questions.'}
              </div>
            ) : (
              visibleDoubts.map(renderDoubtCard)
            )}
          </div>
        );
      })()}

      {/* SAVED ANSWERS */}
      {tab === 'saved' && (
        <div className="space-y-4">
          {savedAnswers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              No saved answers yet. Click Save on any helpful answer to bookmark it for exam revision.
            </div>
          ) : (
            savedAnswers.map((item) => (
              <div key={String(item.answer_id)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {String(item.doubt_subject)}
                    {item.doubt_semester ? ` · ${String(item.doubt_semester)}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleSave(String(item.answer_id))}
                    className="text-blue-700 font-semibold hover:underline"
                  >
                    Remove Bookmark
                  </button>
                </div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {String(item.doubt_title)}
                </h3>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{String(item.answer_body)}</p>
                <p className="text-xs text-slate-500 pt-1">
                  Answered by {String(item.senior_name)}
                  {item.senior_college ? ` (${String(item.senior_college)})` : ''}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* STUDY TIPS */}
      {tab === 'study_tips' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateTip}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">Share a Study Tip</h2>
            <input
              type="text"
              required
              value={tipSubject}
              onChange={(e) => setTipSubject(e.target.value)}
              placeholder="Subject (e.g. Engineering Maths 1)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              required
              minLength={4}
              value={tipTitle}
              onChange={(e) => setTipTitle(e.target.value)}
              placeholder="Tip headline"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <textarea
              required
              minLength={10}
              rows={4}
              value={tipContent}
              onChange={(e) => setTipContent(e.target.value)}
              placeholder="Share exam prep advice, formula tricks, or lab survival notes..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="w-full h-10 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              Publish Tip
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            {tips.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                No study tips published yet.
              </div>
            ) : (
              tips.map((t) => (
                <div key={String(t.id)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {String(t.subject)} · By {String(t.author_name)}
                      {t.author_college ? ` (${String(t.author_college)})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleVoteTip(String(t.id))}
                      className={`px-3 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 tabular-nums ${
                        t.voted
                          ? 'bg-blue-50 border-blue-200 text-blue-700'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      {Number(t.helpful_count || 0)}
                    </button>
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900">{String(t.title)}</h3>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{String(t.content)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SKILL SWAP */}
      {tab === 'skill_swap' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateSwap}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">Post a Skill Swap</h2>
            <input
              type="text"
              required
              value={offerSkill}
              onChange={(e) => setOfferSkill(e.target.value)}
              placeholder="Skill I can teach (e.g. Python)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              required
              value={wantSkill}
              onChange={(e) => setWantSkill(e.target.value)}
              placeholder="Skill I want to learn (e.g. VLSI)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <textarea
              rows={3}
              value={swapDesc}
              onChange={(e) => setSwapDesc(e.target.value)}
              placeholder="Preferred schedule or learning goal..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="w-full h-10 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              Create Swap
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            {swaps.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                No skill swaps listed yet. Offer a skill you know to learn something new!
              </div>
            ) : (
              swaps.map((sw) => (
                <div
                  key={String(sw.id)}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <span>Offers: {String(sw.offer_skill)}</span>
                      <Repeat className="w-4 h-4 text-blue-700" />
                      <span>Wants: {String(sw.want_skill)}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {String(sw.author_name)}
                      {sw.author_college ? ` · ${String(sw.author_college)}` : ''} ·{' '}
                      <span className="capitalize">{String(sw.status)}</span>
                    </p>
                    {Boolean(sw.description) && (
                      <p className="text-xs text-slate-700 mt-1.5">{String(sw.description)}</p>
                    )}
                  </div>
                  {sw.status === 'open' && sw.author_id !== user.id && (
                    <button
                      type="button"
                      onClick={() => handleMatchSwap(String(sw.id))}
                      className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shrink-0"
                    >
                      Propose Swap
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* VOLUNTARY THANK-YOU REWARD & CERTIFICATE MODAL */}
      {rewardTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendThankYou}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Send Thank-You Reward &amp; Certificate
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Voluntary appreciation for {rewardTarget.answer.author_name}
                  {rewardTarget.answer.response_minutes <= 30
                    ? ' (+15 speed bonus included for quick response!)'
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRewardTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Choose Appreciation Badge
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {BADGE_OPTIONS.map((b) => (
                  <button
                    key={b.type}
                    type="button"
                    onClick={() => setBadgeType(b.type)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      badgeType === b.type
                        ? 'border-blue-700 bg-blue-50 text-blue-950'
                        : 'border-slate-300 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{b.type}</span>
                      <span className="font-mono-tabular text-amber-700">+{b.points}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">{b.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCertificate}
                onChange={(e) => setIncludeCertificate(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-xs text-slate-700">
                <strong className="text-slate-900">Include a voluntary e-Certificate of Appreciation</strong>{' '}
                (adds a verifiable mentoring record to {rewardTarget.answer.author_name}&apos;s profile).
              </span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Personal Thank-You Note (optional)
              </label>
              <textarea
                rows={2}
                value={thankNote}
                onChange={(e) => setThankNote(e.target.value)}
                placeholder="e.g. Thanks for replying fast before my quiz!"
                className="w-full p-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRewardTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                Send Appreciation
              </button>
            </div>
          </form>
        </div>
      )}
      {/* ISSUED CERTIFICATE MODAL */}
      {viewingCertificate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full space-y-3">
            <div className="no-print flex justify-end">
              <button
                type="button"
                onClick={() => setViewingCertificate(null)}
                className="p-2 rounded-lg bg-white text-slate-700 hover:bg-slate-100 shadow-sm"
                aria-label="Close certificate"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <CertificateCard
              badgeTitle={viewingCertificate.badge_type}
              seniorName={viewingCertificate.senior_name}
              seniorCollege={viewingCertificate.senior_college}
              juniorName={viewingCertificate.junior_name}
              juniorCollege={viewingCertificate.junior_college}
              subject={viewingCertificate.doubt_subject || viewingCertificate.doubt_title}
              thankNote={viewingCertificate.thank_note}
              certificateCode={viewingCertificate.certificate_code}
              issuedDate={new Date(viewingCertificate.created_at).toLocaleDateString()}
              pointsAwarded={viewingCertificate.points_awarded}
              onPrint={() => window.print()}
            />
          </div>
        </div>
      )}
    </div>
  );
};
