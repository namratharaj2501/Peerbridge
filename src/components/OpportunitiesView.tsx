import React, { useEffect, useState } from 'react';
import { Plus, Search, ExternalLink, Bookmark, CheckCircle2, X } from 'lucide-react';
import { apiRequest, safeUrl } from '../lib/api.ts';
import type { OpportunityItem } from '../types.ts';

const OPP_CATEGORIES = [
  'Internship',
  'Hackathon',
  'Workshop',
  'Competition',
  'Volunteer',
  'Technical Club',
  'Project Collaboration',
] as const;

export const OpportunitiesView: React.FC = () => {
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [category, setCategory] = useState('');
  const [scope, setScope] = useState<'all' | 'my_college'>('all');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [org, setOrg] = useState('');
  const [newCat, setNewCat] = useState<string>('Internship');
  const [newScope, setNewScope] = useState<'all_colleges' | 'my_college'>('all_colleges');
  const [deadline, setDeadline] = useState('');
  const [applyUrl, setApplyUrl] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [description, setDescription] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadOpportunities = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (scope !== 'all') params.set('scope', scope);
      if (q) params.set('q', q);
      const res = await apiRequest<{ opportunities: OpportunityItem[] }>(
        `/opportunities?${params.toString()}`
      );
      setOpportunities(res.opportunities);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load opportunities.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOpportunities();
  }, [category, scope]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/opportunities', {
        method: 'POST',
        body: JSON.stringify({
          category: newCat,
          title,
          organization: org,
          scope: newScope,
          deadline,
          applyUrl,
          description,
          skills: skillsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      setShowCreate(false);
      setTitle('');
      setOrg('');
      setDeadline('');
      setApplyUrl('');
      setSkillsText('');
      setDescription('');
      setNotice('Opportunity published.');
      loadOpportunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish opportunity.');
    }
  };

  const handleInteract = async (id: string, status: 'saved' | 'applied' | 'remove') => {
    await apiRequest(`/opportunities/${id}/interact`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    loadOpportunities();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Opportunities</h1>
          <p className="text-sm text-slate-600">
            Internships, hackathons, workshops, competitions, volunteering, clubs, and project collaborations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> Post Opportunity
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Filter bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadOpportunities()}
            placeholder="Search internships, clubs, competitions..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="">All Categories</option>
          {OPP_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as 'all' | 'my_college')}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="all">All Colleges</option>
          <option value="my_college">My College Only</option>
        </select>
      </div>

      {loading ? (
        <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : opportunities.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No opportunities posted yet. Share a real internship, club opening, or competition above!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {opportunities.map((op) => {
            const safeLink = safeUrl(op.apply_url);
            return (
              <div
                key={op.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500">
                    {op.category} · {op.organization}
                    {op.deadline ? ` · Deadline: ${op.deadline}` : ''}
                  </p>
                  <h2 className="font-display text-lg font-bold text-slate-900 mt-1">{op.title}</h2>
                  <p className="text-sm text-slate-700 mt-2 whitespace-pre-wrap">{op.description}</p>
                  {op.skills.length > 0 && (
                    <p className="text-xs text-slate-500 mt-2">
                      Skills: {op.skills.join(' · ')}
                    </p>
                  )}
                  <p className="text-xs text-slate-400 mt-2">
                    Shared by {op.author_name}
                    {op.author_college ? ` (${op.author_college})` : ''}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleInteract(op.id, op.my_status === 'saved' ? 'remove' : 'saved')
                      }
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                        op.my_status === 'saved'
                          ? 'bg-blue-50 border-blue-200 text-blue-700'
                          : 'border-slate-300 text-slate-700'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      {op.my_status === 'saved' ? 'Saved' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleInteract(op.id, op.my_status === 'applied' ? 'remove' : 'applied')
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                        op.my_status === 'applied'
                          ? 'bg-teal-700 text-white'
                          : 'bg-blue-700 text-white hover:bg-blue-800'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {op.my_status === 'applied' ? 'Applied' : 'Mark Applied'}
                    </button>
                  </div>

                  {safeLink && (
                    <a
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1"
                    >
                      Apply Link <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* POST OPPORTUNITY MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Post Opportunity</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {OPP_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={newScope}
                onChange={(e) => setNewScope(e.target.value as 'all_colleges' | 'my_college')}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="all_colleges">All Colleges</option>
                <option value="my_college">My College Only</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Role or opportunity title"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={org}
                onChange={(e) => setOrg(e.target.value)}
                placeholder="Company, Club, or Host"
                className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                placeholder="Deadline (e.g. Jan 20, 2027)"
                className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <input
              type="url"
              value={applyUrl}
              onChange={(e) => setApplyUrl(e.target.value)}
              placeholder="Application URL (https://...)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="Relevant skills (comma-separated)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Eligibility, stipend/benefits, and details..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
              >
                Publish
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
