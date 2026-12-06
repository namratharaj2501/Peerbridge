import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Bell,
  Users,
  Check,
  X,
  Plus,
  Download,
  ExternalLink,
  Search,
} from 'lucide-react';
import { apiRequest, downloadEventIcs } from '../lib/api.ts';
import type { CampusEvent, College, UserProfile } from '../types.ts';

interface EventsHubViewProps {
  user: UserProfile;
}

const CATEGORIES = [
  'Technical',
  'Cultural',
  'Sports',
  'Academic',
  'Hackathon',
  'Workshop',
  'Seminar',
] as const;

export const EventsHubView: React.FC<EventsHubViewProps> = ({ user }) => {
  const [mode, setMode] = useState<'upcoming' | 'registered' | 'history' | 'moderation'>('upcoming');
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [scope, setScope] = useState<'all' | 'college' | 'inter-college'>('all');
  const [category, setCategory] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  // Create Event modal
  const [showCreate, setShowCreate] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evScope, setEvScope] = useState<'college' | 'inter-college'>('inter-college');
  const [evCategory, setEvCategory] = useState<string>('Hackathon');
  const [evDesc, setEvDesc] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evVenue, setEvVenue] = useState('');
  const [evClub, setEvClub] = useState('');
  const [evMaxTeam, setEvMaxTeam] = useState(4);

  // Team finder modal
  const [teamModalEvent, setTeamModalEvent] = useState<CampusEvent | null>(null);
  const [teamName, setTeamName] = useState('');
  const [lookingFor, setLookingFor] = useState('');
  const [teamMax, setTeamMax] = useState(4);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const canModerate = user.isModerator || user.isCoordinator;

  useEffect(() => {
    apiRequest<{ colleges: College[] }>('/colleges')
      .then((res) => setColleges(res.colleges))
      .catch(() => {});
  }, []);

  const loadEvents = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ mode });
      if (scope !== 'all') params.set('scope', scope);
      if (category) params.set('category', category);
      if (collegeId) params.set('collegeId', collegeId);
      if (q) params.set('q', q);
      const res = await apiRequest<{ events: CampusEvent[] }>(`/events?${params.toString()}`);
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load events.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, [mode, scope, category, collegeId]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ autoApproved: boolean }>('/events', {
        method: 'POST',
        body: JSON.stringify({
          title: evTitle,
          scope: evScope,
          category: evCategory,
          description: evDesc,
          startAt: evStart,
          endAt: evEnd || evStart,
          venue: evVenue,
          clubName: evClub,
          maxTeamSize: evMaxTeam,
        }),
      });
      setShowCreate(false);
      setEvTitle('');
      setEvDesc('');
      setEvVenue('');
      setEvClub('');
      setNotice(
        res.autoApproved
          ? 'Event published immediately with your Coordinator/Moderator privileges.'
          : 'Event submitted for coordinator/moderator verification.'
      );
      loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit event.');
    }
  };

  const handleRegisterAction = async (
    eventId: string,
    action?: 'toggle_reminder' | 'mark_attended'
  ) => {
    try {
      await apiRequest(`/events/${eventId}/register`, {
        method: 'POST',
        body: JSON.stringify(action ? { action } : {}),
      });
      loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleModerate = async (eventId: string, status: 'approved' | 'rejected') => {
    await apiRequest(`/events/${eventId}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setNotice(`Event ${status}.`);
    loadEvents();
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamModalEvent) return;
    try {
      await apiRequest(`/events/${teamModalEvent.id}/teams`, {
        method: 'POST',
        body: JSON.stringify({ teamName, lookingFor, maxMembers: teamMax }),
      });
      setTeamName('');
      setLookingFor('');
      setNotice('Team created! Students can now join your team.');
      setTeamModalEvent(null);
      loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create team.');
    }
  };

  const handleJoinTeam = async (teamId: string) => {
    try {
      await apiRequest(`/teams/${teamId}/join`, { method: 'POST' });
      loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update team membership.');
    }
  };

  const buildGoogleCalendarUrl = (ev: CampusEvent) => {
    const fmt = (iso: string) =>
      new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: ev.title,
      dates: `${fmt(ev.start_at)}/${fmt(ev.end_at || ev.start_at)}`,
      details: ev.description,
      location: `${ev.venue} (${ev.college_name})`,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Campus Events Hub</h1>
          <p className="text-sm text-slate-600">
            College-specific &amp; inter-college hackathons, workshops, fests, team finder, and calendar sync.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            <button
              type="button"
              onClick={() => setMode('upcoming')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                mode === 'upcoming' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => setMode('registered')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                mode === 'registered' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              My Registrations
            </button>
            <button
              type="button"
              onClick={() => setMode('history')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                mode === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Participation History
            </button>
            {canModerate && (
              <button
                type="button"
                onClick={() => setMode('moderation')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                  mode === 'moderation' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Moderation Queue
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {canModerate ? 'Publish Event' : 'Submit Event'}
          </button>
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

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadEvents()}
            placeholder="Search events, clubs, venues..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as 'all' | 'college' | 'inter-college')}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="all">All Scopes</option>
          <option value="inter-college">Inter-College</option>
          <option value="college">College-Specific</option>
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={collegeId}
          onChange={(e) => setCollegeId(e.target.value)}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="">All Host Colleges</option>
          {colleges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.short_name || c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Event Cards */}
      {loading ? (
        <div className="h-44 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : events.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No events found for this view.</p>
          <p className="text-xs text-slate-500 mt-1">
            Submit a real campus event, hackathon, or workshop to invite students across colleges.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((ev) => (
            <article key={ev.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">
                    {ev.category} · {ev.scope === 'inter-college' ? 'Inter-College' : 'Campus Only'} ·{' '}
                    {ev.college_name}
                    {ev.club_name ? ` · ${ev.club_name}` : ''}
                    {ev.organizerIsCoordinator ? ' · Verified Coordinator' : ''}
                  </p>
                  <h2 className="font-display text-xl font-bold text-slate-900 mt-1">{ev.title}</h2>
                  <p className="text-xs text-slate-600 mt-1 tabular-nums">
                    {new Date(ev.start_at).toLocaleString()} · {ev.venue} ·{' '}
                    {ev.registrations_count} registered
                  </p>
                </div>

                <span
                  className={`text-xs font-semibold capitalize ${
                    ev.moderation_status === 'approved'
                      ? 'text-teal-700'
                      : ev.moderation_status === 'rejected'
                        ? 'text-red-600'
                        : 'text-amber-700'
                  }`}
                >
                  {ev.moderation_status}
                </span>
              </div>

              <p className="text-sm text-slate-700 whitespace-pre-wrap">{ev.description}</p>

              {/* Event Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                {ev.moderation_status === 'approved' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRegisterAction(ev.id)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                        ev.isRegistered
                          ? 'bg-teal-700 text-white hover:bg-teal-800'
                          : 'bg-blue-700 text-white hover:bg-blue-800'
                      }`}
                    >
                      {ev.isRegistered ? 'Registered (Cancel)' : 'Register'}
                    </button>

                    {ev.isRegistered && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRegisterAction(ev.id, 'toggle_reminder')}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                            ev.reminderEnabled
                              ? 'border-blue-300 bg-blue-50 text-blue-800'
                              : 'border-slate-300 text-slate-700'
                          }`}
                        >
                          <Bell className="w-3.5 h-3.5" />
                          {ev.reminderEnabled ? 'Reminder On' : 'Set Reminder'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRegisterAction(ev.id, 'mark_attended')}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                            ev.attended
                              ? 'border-teal-300 bg-teal-50 text-teal-800'
                              : 'border-slate-300 text-slate-700'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {ev.attended ? 'Attended' : 'Mark Attended'}
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => downloadEventIcs(ev.id, ev.title)}
                      className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> .ICS File
                    </button>

                    <a
                      href={buildGoogleCalendarUrl(ev)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <Calendar className="w-3.5 h-3.5" /> Google Calendar
                      <ExternalLink className="w-3 h-3" />
                    </a>

                    <button
                      type="button"
                      onClick={() => setTeamModalEvent(ev)}
                      className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <Users className="w-3.5 h-3.5" /> Find / Create Team
                    </button>
                  </>
                )}

                {ev.moderation_status === 'pending' && canModerate && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleModerate(ev.id, 'approved')}
                      className="px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold"
                    >
                      Approve Event
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModerate(ev.id, 'rejected')}
                      className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>

              {/* Team Finder List */}
              {ev.teams && ev.teams.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-bold text-slate-900">Teams Looking for Members</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {ev.teams.map((tm) => (
                      <div
                        key={tm.id}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{tm.team_name}</p>
                          <p className="text-[11px] text-slate-600 truncate">
                            Needs: {tm.looking_for} · Lead: {tm.leader_name}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {tm.member_count}/{tm.max_members} members
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleJoinTeam(tm.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold shrink-0 ${
                            tm.is_member
                              ? 'border border-slate-300 bg-white text-slate-700'
                              : 'bg-blue-700 text-white'
                          }`}
                        >
                          {tm.is_member ? 'Leave' : 'Join'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* CREATE EVENT MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateEvent}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {canModerate ? 'Publish Campus Event' : 'Submit Event for Approval'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              type="text"
              required
              minLength={4}
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event title"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />

            <div className="grid grid-cols-2 gap-3">
              <select
                value={evScope}
                onChange={(e) => setEvScope(e.target.value as 'college' | 'inter-college')}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="inter-college">Inter-College</option>
                <option value="college">College-Specific</option>
              </select>
              <select
                value={evCategory}
                onChange={(e) => setEvCategory(e.target.value)}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Start Date &amp; Time</label>
                <input
                  type="datetime-local"
                  required
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">End Date &amp; Time</label>
                <input
                  type="datetime-local"
                  required
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={evVenue}
                onChange={(e) => setEvVenue(e.target.value)}
                placeholder="Venue or Online link"
                className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={evClub}
                onChange={(e) => setEvClub(e.target.value)}
                placeholder="Club / Organizer name"
                className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-600 mb-1">Max Team Size (for Team Finder)</label>
              <input
                type="number"
                min={1}
                max={12}
                value={evMaxTeam}
                onChange={(e) => setEvMaxTeam(Number(e.target.value))}
                className="w-28 h-10 px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
              />
            </div>

            <textarea
              required
              minLength={10}
              rows={3}
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              placeholder="Describe the agenda, eligibility, and prizes or takeaways..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
              >
                {canModerate ? 'Publish Now' : 'Submit for Review'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TEAM FINDER MODAL */}
      {teamModalEvent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTeam}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Create Team for {teamModalEvent.title}
              </h2>
              <button
                type="button"
                onClick={() => setTeamModalEvent(null)}
                className="p-1 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Team name"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              required
              value={lookingFor}
              onChange={(e) => setLookingFor(e.target.value)}
              placeholder="Looking for (e.g. Frontend Dev, Hardware Designer)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="number"
              min={2}
              max={teamModalEvent.max_team_size || 6}
              value={teamMax}
              onChange={(e) => setTeamMax(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTeamModalEvent(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
              >
                Create Team
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
