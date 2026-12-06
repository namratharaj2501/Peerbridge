import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Check, X, MessageSquare, Calendar, Award, Users, Briefcase } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { UserProfile } from '../types.ts';

interface DashboardData {
  recommendedSeniors: Array<{
    id: string;
    fullName: string;
    collegeName: string;
    department: string;
    academicYear: string;
    verificationStatus: string;
    skills: string[];
    badges?: string[];
    thankYouCount?: number;
    rewardPoints: number;
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    category: string;
    scope: string;
    college_name: string;
    start_at: string;
    venue: string;
    isRegistered: boolean;
    registrations_count: number;
  }>;
  pendingConnections: Array<{
    id: string;
    requester_id: string;
    requester_name: string;
    requester_role: string;
    requester_college: string;
    note: string;
    created_at: string;
  }>;
  unreadMessagesCount: number;
  recentMessages: Array<{
    id: string;
    sender_id: string;
    sender_name: string;
    sender_college: string;
    body: string;
    created_at: string;
  }>;
  mentorshipUpdates: Array<{
    id: string;
    topic: string;
    scheduled_for: string;
    status: string;
    senior_name: string;
    junior_name: string;
  }>;
  opportunities: Array<{
    id: string;
    category: string;
    title: string;
    organization: string;
    deadline: string;
  }>;
  stats: {
    rewardPoints: number;
    certificatesCount: number;
    doubtsCount: number;
    pendingRequestsCount: number;
  };
}

interface DashboardViewProps {
  user: UserProfile;
  onNavigate: (tab: string) => void;
  onOpenChat: (peerId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ user, onNavigate, onOpenChat }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectingId, setConnectingId] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      setError('');
      const res = await apiRequest<DashboardData>('/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleRespondConnection = async (connId: string, decision: 'accepted' | 'rejected') => {
    try {
      await apiRequest(`/connections/${connId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update request.');
    }
  };

  const handleQuickConnect = async (seniorId: string) => {
    setConnectingId(seniorId);
    try {
      await apiRequest('/connections/request', {
        method: 'POST',
        body: JSON.stringify({ recipientId: seniorId, note: 'Hi! Looking to connect on PeerBridge.' }),
      });
      loadDashboard();
    } catch {
      // Ignore if already sent
    } finally {
      setConnectingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {user.role === 'senior' ? 'Senior Mentor' : 'Junior Student'}
            {user.collegeName ? ` · ${user.collegeName}` : ''}
            {user.department ? ` · ${user.department}` : ''}
            {user.semester ? ` · ${user.semester}` : ''}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Welcome back, {user.fullName}
          </h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('academic')}
            className="px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            {user.role === 'junior' ? 'Ask a Doubt' : 'Answer Doubts'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('events')}
            className="px-4 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Browse Events
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 4-column metric strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('rewards')}
          className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Reward Points</span>
            <Award className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {data?.stats.rewardPoints ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {data?.stats.certificatesCount ?? 0} e-certificates earned
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('connect')}
          className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending Requests</span>
            <Users className="w-4 h-4 text-blue-700" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {data?.stats.pendingRequestsCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">Connection invites</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('connect')}
          className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Unread Messages</span>
            <MessageSquare className="w-4 h-4 text-teal-700" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {data?.unreadMessagesCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">Private inbox</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('academic')}
          className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Doubts Asked</span>
            <Calendar className="w-4 h-4 text-slate-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {data?.stats.doubtsCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">Academic Hub</div>
        </button>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 cols */}
        <div className="lg:col-span-7 space-y-6">
          {/* Recommended Seniors */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Recommended Seniors
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('connect')}
                className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1"
              >
                Explore all <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {!data?.recommendedSeniors.length ? (
              <div className="py-8 text-center border-t border-slate-100">
                <p className="text-sm text-slate-600">
                  No senior mentors registered yet. Invite seniors from your college or check back soon.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('connect')}
                  className="mt-3 px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Open Senior Directory
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recommendedSeniors.map((senior) => (
                  <div
                    key={senior.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-sm text-slate-900 truncate">
                          {senior.fullName}
                        </span>
                        {senior.badges?.includes('Helpful Senior') && (
                          <span className="text-xs font-medium text-teal-700">Helpful Senior</span>
                        )}
                        {senior.verificationStatus === 'verified' && !senior.badges?.includes('Helpful Senior') && (
                          <span className="text-xs font-medium text-teal-700">Verified</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {senior.academicYear ? `${senior.academicYear}` : ''}
                        {senior.department ? ` · ${senior.department}` : ''}
                        {senior.collegeName ? ` · ${senior.collegeName}` : ''}
                        {typeof senior.thankYouCount === 'number' && senior.thankYouCount > 0
                          ? ` · ${senior.thankYouCount} thank-yous`
                          : senior.rewardPoints > 0
                            ? ` · ${senior.rewardPoints} pts`
                            : ''}
                      </p>
                      {senior.skills.length > 0 && (
                        <p className="text-xs text-slate-600 mt-1 truncate">
                          {senior.skills.slice(0, 4).join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={connectingId === senior.id}
                      onClick={() => handleQuickConnect(senior.id)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 hover:border-blue-700 hover:text-blue-700 text-xs font-semibold text-slate-700 transition-colors shrink-0"
                    >
                      {connectingId === senior.id ? 'Sent' : 'Connect'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Personalized Events */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Personalized Campus & Inter-College Events
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1"
              >
                Events Hub <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {!data?.upcomingEvents.length ? (
              <div className="py-8 text-center border-t border-slate-100">
                <p className="text-sm text-slate-600">
                  No upcoming approved events yet. Students and coordinators can submit real events in the Events Hub.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('events')}
                  className="mt-3 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  Submit an Event
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        {ev.category} · {ev.scope === 'inter-college' ? 'Inter-College' : ev.college_name} ·{' '}
                        <span className="tabular-nums">
                          {new Date(ev.start_at).toLocaleDateString()}
                        </span>
                      </p>
                      <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{ev.title}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {ev.venue} · {ev.registrations_count} registered
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('events')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      {ev.isRegistered ? 'Registered' : 'View'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right 5 cols */}
        <div className="lg:col-span-5 space-y-6">
          {/* Pending Requests */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 mb-4">
              Pending Connection Requests
            </h2>
            {!data?.pendingConnections.length ? (
              <p className="text-sm text-slate-500 py-4 border-t border-slate-100">
                You have no pending connection requests.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.pendingConnections.map((req) => (
                  <div key={req.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{req.requester_name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {req.requester_role === 'senior' ? 'Senior' : 'Junior'}
                        {req.requester_college ? ` · ${req.requester_college}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRespondConnection(req.id, 'accepted')}
                        aria-label="Accept request"
                        className="p-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespondConnection(req.id, 'rejected')}
                        aria-label="Decline request"
                        className="p-2 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Messages & Mentorship */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Recent Messages & Mentorship
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('connect')}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Open Inbox
              </button>
            </div>

            {!data?.recentMessages.length && !data?.mentorshipUpdates.length ? (
              <p className="text-sm text-slate-500 py-4 border-t border-slate-100">
                No recent messages or mentorship bookings yet.
              </p>
            ) : (
              <div className="space-y-3 border-t border-slate-100 pt-3">
                {data?.recentMessages.map((msg) => (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => onOpenChat(msg.sender_id)}
                    className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-blue-300 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">{msg.sender_name}</span>
                      <span className="tabular-nums">
                        {new Date(msg.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-1">{msg.body}</p>
                  </button>
                ))}
                {data?.mentorshipUpdates.map((bk) => (
                  <div key={bk.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{bk.topic}</span>
                      <span className="font-medium text-blue-700 capitalize">{bk.status}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {bk.senior_name} & {bk.junior_name} · {bk.scheduled_for}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Opportunities */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-slate-600" />
                Opportunities
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('opportunities')}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                See all
              </button>
            </div>
            {!data?.opportunities.length ? (
              <p className="text-sm text-slate-500 py-4 border-t border-slate-100">
                No opportunities posted yet. Seniors and coordinators can share internships, hackathons, and clubs.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.opportunities.map((op) => (
                  <div key={op.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-xs text-slate-500">
                      {op.category} · {op.organization}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 mt-0.5">{op.title}</p>
                    {op.deadline && (
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Deadline: {op.deadline}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
