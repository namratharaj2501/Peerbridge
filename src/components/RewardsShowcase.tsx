import React, { useEffect, useState } from 'react';
import { Award, Zap, HeartHandshake, BookOpenCheck, HelpCircle, ArrowRight } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { CertificateCard } from './CertificateCard.tsx';
import type { ThankYouReward, UserProfile } from '../types.ts';

interface RewardsShowcaseProps {
  user: UserProfile;
  onNavigate: (tab: string) => void;
}

const BADGE_META = [
  {
    name: 'Helpful Senior',
    points: '25 pts',
    description: 'Clear, encouraging guidance that helped a 1st-semester student understand the concept.',
    icon: HeartHandshake,
  },
  {
    name: 'Quick Responder',
    points: '35 pts (+15 speed bonus)',
    description: 'Fast answer within 30 minutes when a junior needed timely clarity before class or labs.',
    icon: Zap,
  },
  {
    name: 'Doubt Solver',
    points: '30 pts',
    description: 'Step-by-step problem solving with clean logic, formulas, or debugging walkthroughs.',
    icon: BookOpenCheck,
  },
  {
    name: 'Concept Clarifier',
    points: '25 pts',
    description: 'Broke down tough engineering fundamentals into intuitive, easy-to-remember notes.',
    icon: Award,
  },
];

export const RewardsShowcase: React.FC<RewardsShowcaseProps> = ({ user, onNavigate }) => {
  const [received, setReceived] = useState<ThankYouReward[]>([]);
  const [sent, setSent] = useState<ThankYouReward[]>([]);
  const [leaderboard, setLeaderboard] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'earned' | 'sent'>('overview');

  useEffect(() => {
    apiRequest<{
      received: ThankYouReward[];
      sent: ThankYouReward[];
      leaderboard: Array<Record<string, unknown>>;
    }>('/rewards/my')
      .then((res) => {
        setReceived(res.received);
        setSent(res.sent);
        setLeaderboard(res.leaderboard);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Thank-You Rewards &amp; e-Certificates
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Voluntary peer appreciation that motivates quick senior help and builds verifiable mentoring records.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap ${
              activeTab === 'overview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('earned')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap tabular-nums ${
              activeTab === 'earned' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            My Certificates ({received.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sent')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap tabular-nums ${
              activeTab === 'sent' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Thanks Sent ({sent.length})
          </button>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* 3-Step Flow Visual Slide */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  How Voluntary Peer Appreciation Works
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Simple 3-step loop built for 1st-semester engineering juniors and helpful seniors.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('academic')}
                className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
              >
                Go to Academic Hub <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center mb-3">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-blue-700">01. Junior asks</p>
                <h3 className="font-display text-base font-bold text-slate-900 mt-1">
                  Post a 1st-Semester Doubt
                </h3>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  Juniors ask questions comfortably on C, Maths, VLSI, or Physics without fear of judgment.
                </p>
              </div>

              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center mb-3">
                  <Zap className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-amber-700">02. Senior answers quickly</p>
                <h3 className="font-display text-base font-bold text-slate-900 mt-1">
                  Fast, Clear Guidance
                </h3>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  Matched seniors get notified in Doubts for Me and earn a speed bonus for answering within 30 minutes.
                </p>
              </div>

              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="w-10 h-10 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center mb-3">
                  <Award className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-teal-700">03. Junior sends thanks</p>
                <h3 className="font-display text-base font-bold text-slate-900 mt-1">
                  Voluntary Badge &amp; e-Certificate
                </h3>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  Once satisfied, the junior voluntarily awards points, a badge, and an e-certificate for resumes and activity records.
                </p>
              </div>
            </div>

            {/* Key Value Points */}
            <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs text-slate-700">
              <div>
                <p className="font-semibold text-slate-900">100% Voluntary</p>
                <p className="mt-0.5 text-slate-600">Given freely by juniors as genuine appreciation, never mandatory.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">Motivates Quality</p>
                <p className="mt-0.5 text-slate-600">Rewards fast, clear explanations over rushed one-liners.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">Resume &amp; Campus Proof</p>
                <p className="mt-0.5 text-slate-600">Seniors build a verifiable portfolio of badges, points, and certificates.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">Welcoming Culture</p>
                <p className="mt-0.5 text-slate-600">Helps first-semester students feel supported from day one.</p>
              </div>
            </div>
          </section>

          {/* Badge Icons + Sample Certificate Mockup */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Appreciation Badges
              </h2>
              <div className="divide-y divide-slate-100">
                {BADGE_META.map((b) => {
                  const Icon = b.icon;
                  return (
                    <div key={b.name} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 text-blue-700 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{b.name}</span>
                          <span className="text-xs font-mono-tabular text-amber-700">{b.points}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">{b.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7">
              <CertificateCard
                isPreview
                badgeTitle="Quick Responder"
                seniorName={user.role === 'senior' ? user.fullName : 'Senior Mentor Name'}
                seniorCollege={user.collegeName || 'Partner Engineering College'}
                juniorName={user.role === 'junior' ? user.fullName : '1st-Semester Junior'}
                juniorCollege={user.collegeName || 'Partner Engineering College'}
                subject="Engineering Mathematics & C Programming"
                thankNote="Thank you for explaining pointers and recursion with a step-by-step memory diagram right before our lab!"
                certificateCode="PB-2026-SAMPLE"
                issuedDate={new Date().toLocaleDateString()}
                pointsAwarded={50}
              />
            </div>
          </div>

          {/* Active Mentors Leaderboard (only real earned points) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 mb-3">
              Recognized Senior Mentors
            </h2>
            {leaderboard.length === 0 ? (
              <p className="text-sm text-slate-500">
                No thank-you points awarded yet. Once juniors reward helpful answers in the Academic Hub, top mentors will appear here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2.5 pr-4 font-medium">Senior</th>
                      <th className="py-2.5 pr-4 font-medium">College &amp; Department</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Certificates</th>
                      <th className="py-2.5 font-medium text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {leaderboard.map((row) => (
                      <tr key={String(row.id)}>
                        <td className="py-3 pr-4 font-semibold text-slate-900">{String(row.full_name)}</td>
                        <td className="py-3 pr-4 text-slate-600">
                          {String(row.college_name || '—')}
                          {row.department ? ` · ${String(row.department)}` : ''}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono-tabular">
                          {Number(row.certificates_count || 0)}
                        </td>
                        <td className="py-3 text-right font-mono-tabular font-semibold text-blue-700">
                          {Number(row.reward_points || 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'earned' && (
        <div className="space-y-5">
          {loading ? (
            <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ) : received.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-slate-700">No thank-you certificates earned yet.</p>
              <p className="text-xs text-slate-500 mt-1">
                Answer a junior&apos;s question in Doubts for Me to earn badges, points, and voluntary e-certificates.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('academic')}
                className="mt-4 px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
              >
                Browse Open Doubts
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {received.map((r) => (
                <CertificateCard
                  key={r.id}
                  badgeTitle={r.badge_type}
                  seniorName={r.senior_name}
                  seniorCollege={r.senior_college}
                  juniorName={r.junior_name}
                  juniorCollege={r.junior_college}
                  subject={r.doubt_subject || r.doubt_title}
                  thankNote={r.thank_note}
                  certificateCode={r.certificate_code}
                  issuedDate={new Date(r.created_at).toLocaleDateString()}
                  pointsAwarded={r.points_awarded}
                  onPrint={() => window.print()}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'sent' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 mb-4">
            Appreciation Sent to Seniors
          </h2>
          {sent.length === 0 ? (
            <p className="text-sm text-slate-500">
              You haven&apos;t sent any thank-you rewards yet. When a senior solves your doubt in My Doubts, you can send a voluntary thank-you badge and e-certificate.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {sent.map((r) => (
                <div key={r.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {r.badge_type} awarded to {r.senior_name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {r.doubt_title || r.doubt_subject || 'Doubt Answer'} ·{' '}
                      <span className="font-mono-tabular">{r.certificate_code}</span> ·{' '}
                      {new Date(r.created_at).toLocaleDateString()}
                    </p>
                    {r.thank_note && <p className="text-xs text-slate-700 mt-1">&ldquo;{r.thank_note}&rdquo;</p>}
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold text-amber-700 shrink-0">
                    +{r.points_awarded} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
