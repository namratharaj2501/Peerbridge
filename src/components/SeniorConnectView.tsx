import React, { useEffect, useState } from 'react';
import {
  Search,
  UserPlus,
  MessageSquare,
  Calendar,
  Check,
  X,
  Send,
  ShieldAlert,
  Award,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiRequest, safeUrl } from '../lib/api.ts';
import type { College, MentorSlot, PortfolioItem, StudentCard, ThankYouReward, UserProfile } from '../types.ts';

interface SeniorConnectViewProps {
  user: UserProfile;
  initialChatPeerId?: string | null;
}

export const SeniorConnectView: React.FC<SeniorConnectViewProps> = ({ user, initialChatPeerId }) => {
  const [subTab, setSubTab] = useState<'discover' | 'connections' | 'messages' | 'mentorship'>(
    initialChatPeerId ? 'messages' : 'discover'
  );

  // Directory filters
  const [students, setStudents] = useState<StudentCard[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [q, setQ] = useState('');
  const [collegeScope, setCollegeScope] = useState<'all' | 'my_college' | 'other_colleges'>('all');
  const [collegeId, setCollegeId] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'senior' | 'junior'>('all');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Selected student modal
  const [selectedProfile, setSelectedProfile] = useState<{
    student: StudentCard & { certificates?: ThankYouReward[] };
  } | null>(null);
  const [bookingTopic, setBookingTopic] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');

  // Connections
  const [connections, setConnections] = useState<Array<Record<string, unknown>>>([]);

  // Messages
  const [threads, setThreads] = useState<Array<Record<string, unknown>>>([]);
  const [activePeerId, setActivePeerId] = useState<string | null>(initialChatPeerId ?? null);
  const [activePeerInfo, setActivePeerInfo] = useState<Record<string, unknown> | null>(null);
  const [messages, setMessages] = useState<Array<Record<string, unknown>>>([]);
  const [messageInput, setMessageInput] = useState('');

  // Mentorship
  const [slots, setSlots] = useState<MentorSlot[]>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [newSlotDay, setNewSlotDay] = useState('Saturday');
  const [newSlotTime, setNewSlotTime] = useState('5:00 PM - 6:00 PM');
  const [newSlotTopic, setNewSlotTopic] = useState('');
  const [newSlotMode, setNewSlotMode] = useState('Online');

  // Report modal
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialChatPeerId) {
      setSubTab('messages');
      setActivePeerId(initialChatPeerId);
    }
  }, [initialChatPeerId]);

  useEffect(() => {
    apiRequest<{ colleges: College[] }>('/colleges')
      .then((res) => setColleges(res.colleges))
      .catch(() => {});
  }, []);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (collegeScope !== 'all') params.set('collegeScope', collegeScope);
      if (collegeId) params.set('collegeId', collegeId);
      if (roleFilter !== 'all') params.set('role', roleFilter);
      if (department) params.set('department', department);
      if (year) params.set('year', year);
      if (skillFilter) params.set('skill', skillFilter);
      const res = await apiRequest<{ students: StudentCard[] }>(`/students?${params.toString()}`);
      setStudents(res.students);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load directory.');
    } finally {
      setLoading(false);
    }
  };

  const loadConnections = async () => {
    const res = await apiRequest<{ connections: Array<Record<string, unknown>> }>('/connections');
    setConnections(res.connections);
  };

  const loadThreads = async () => {
    const res = await apiRequest<{ threads: Array<Record<string, unknown>> }>('/messages/threads');
    setThreads(res.threads);
  };

  const loadChat = async (peerId: string) => {
    try {
      setError('');
      const res = await apiRequest<{ peer: Record<string, unknown>; messages: Array<Record<string, unknown>> }>(
        `/messages/${peerId}`
      );
      setActivePeerInfo(res.peer);
      setMessages(res.messages);
      loadThreads();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open chat.');
    }
  };

  const loadMentorship = async () => {
    const [sRes, bRes] = await Promise.all([
      apiRequest<{ slots: MentorSlot[] }>('/mentorship/slots'),
      apiRequest<{ bookings: Array<Record<string, unknown>> }>('/mentorship/bookings'),
    ]);
    setSlots(sRes.slots);
    setBookings(bRes.bookings);
  };

  useEffect(() => {
    if (subTab === 'discover') loadStudents();
    if (subTab === 'connections') loadConnections();
    if (subTab === 'messages') {
      loadThreads();
      if (activePeerId) loadChat(activePeerId);
    }
    if (subTab === 'mentorship') loadMentorship();
  }, [subTab, collegeScope, collegeId, roleFilter, department, year]);

  useEffect(() => {
    if (subTab === 'messages' && activePeerId) {
      loadChat(activePeerId);
    }
  }, [activePeerId]);

  const handleConnect = async (recipientId: string) => {
    setError('');
    try {
      await apiRequest('/connections/request', {
        method: 'POST',
        body: JSON.stringify({ recipientId }),
      });
      setNotice('Connection request sent.');
      loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send request.');
    }
  };

  const handleRespond = async (connId: string, decision: 'accepted' | 'rejected') => {
    try {
      await apiRequest(`/connections/${connId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      loadConnections();
      loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const openStudentProfile = async (studentId: string) => {
    try {
      const res = await apiRequest<{ student: StudentCard & { certificates?: ThankYouReward[] } }>(
        `/students/${studentId}`
      );
      setSelectedProfile(res);
      setSelectedSlotId(res.student.mentorSlots?.[0]?.id ?? '');
      setBookingTopic(res.student.mentorSlots?.[0]?.topic ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile.');
    }
  };

  const handleBookMentorship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile) return;
    setError('');
    try {
      await apiRequest('/mentorship/bookings', {
        method: 'POST',
        body: JSON.stringify({
          slotId: selectedSlotId || undefined,
          seniorId: selectedProfile.student.id,
          topic: bookingTopic,
          scheduledFor: bookingDate,
          notes: bookingNotes,
        }),
      });
      setNotice('Mentorship session requested!');
      setBookingTopic('');
      setBookingDate('');
      setBookingNotes('');
      setSelectedProfile(null);
      setSubTab('mentorship');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeerId || !messageInput.trim()) return;
    setError('');
    try {
      await apiRequest('/messages', {
        method: 'POST',
        body: JSON.stringify({ recipientId: activePeerId, body: messageInput.trim() }),
      });
      setMessageInput('');
      loadChat(activePeerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message failed.');
    }
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/mentorship/slots', {
        method: 'POST',
        body: JSON.stringify({
          dayLabel: newSlotDay,
          timeWindow: newSlotTime,
          topic: newSlotTopic,
          mode: newSlotMode,
        }),
      });
      setNewSlotTopic('');
      setNotice('Availability slot published.');
      loadMentorship();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish slot.');
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    await apiRequest(`/mentorship/slots/${slotId}`, { method: 'DELETE' });
    loadMentorship();
  };

  const handleBookingStatus = async (bookingId: string, status: 'confirmed' | 'completed' | 'cancelled') => {
    await apiRequest(`/mentorship/bookings/${bookingId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadMentorship();
  };

  const handleBlockUser = async (targetUserId: string) => {
    await apiRequest('/trust/block', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
    setSelectedProfile(null);
    setNotice('User blocked. You will no longer see each other or receive messages.');
    loadStudents();
    loadConnections();
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetId) return;
    await apiRequest('/trust/report', {
      method: 'POST',
      body: JSON.stringify({ targetType: 'user', targetId: reportTargetId, reason: reportReason }),
    });
    setReportTargetId(null);
    setReportReason('');
    setNotice('Report submitted to platform moderators.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Senior Connect</h1>
          <p className="text-sm text-slate-600">
            Discover verified seniors & peers across colleges, connect, message, and book mentorship.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['discover', 'connections', 'messages', 'mentorship'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSubTab(tab)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                subTab === tab
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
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

      {/* DISCOVER TAB */}
      {subTab === 'discover' && (
        <div className="space-y-5">
          {/* Search & Filters Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadStudents()}
                  placeholder="Search by name, skill, college, or topic..."
                  className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="button"
                onClick={loadStudents}
                className="h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold whitespace-nowrap"
              >
                Search
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <select
                value={collegeScope}
                onChange={(e) => setCollegeScope(e.target.value as 'all' | 'my_college' | 'other_colleges')}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700"
              >
                <option value="all">All Colleges</option>
                <option value="my_college">My College Only</option>
                <option value="other_colleges">Other Colleges</option>
              </select>

              <select
                value={collegeId}
                onChange={(e) => setCollegeId(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700"
              >
                <option value="">Any Specific College</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.short_name || c.name}
                  </option>
                ))}
              </select>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | 'senior' | 'junior')}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700"
              >
                <option value="all">Seniors & Juniors</option>
                <option value="senior">Seniors Only</option>
                <option value="junior">Juniors Only</option>
              </select>

              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700"
              >
                <option value="">All Years</option>
                {['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadStudents()}
                placeholder="Filter skill (e.g. Python)"
                className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-700"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-44 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : students.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No matching students found yet.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing filters or invite classmates and seniors from your campus to register.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {students.map((st) => (
                <div
                  key={st.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => openStudentProfile(st.id)}
                          className="font-display text-base font-bold text-slate-900 hover:text-blue-700 text-left"
                        >
                          {st.fullName}
                        </button>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {st.role === 'senior' ? 'Senior Mentor' : 'Junior'}
                          {st.badges?.includes('Helpful Senior') ? ' · Helpful Senior' : ''}
                          {st.verificationStatus === 'verified' ? ' · Verified' : ''}
                          {st.isCoordinator ? ' · Coordinator' : ''}
                        </p>
                      </div>
                      {(typeof st.thankYouCount === 'number' && st.thankYouCount > 0) ? (
                        <span className="text-xs font-mono-tabular font-semibold text-amber-700 whitespace-nowrap">
                          {st.thankYouCount} thanks
                        </span>
                      ) : st.rewardPoints > 0 ? (
                        <span className="text-xs font-mono-tabular font-semibold text-amber-700 whitespace-nowrap">
                          {st.rewardPoints} pts
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs text-slate-700 mt-2.5">
                      {st.academicYear ? `${st.academicYear}` : ''}
                      {st.department ? `${st.academicYear ? ' · ' : ''}${st.department}` : ''}
                      {st.collegeName
                        ? `${st.academicYear || st.department ? ' · ' : ''}${st.collegeName}`
                        : !st.academicYear && !st.department
                          ? 'College not specified'
                          : ''}
                    </p>

                    {st.bio && <p className="text-xs text-slate-600 mt-2 line-clamp-2">{st.bio}</p>}

                    {st.skills.length > 0 && (
                      <p className="text-xs text-slate-500 mt-2.5 truncate">
                        Skills: {st.skills.join(' · ')}
                      </p>
                    )}

                    {st.certificatesCount > 0 && (
                      <p className="text-xs text-teal-700 mt-2 flex items-center gap-1 tabular-nums">
                        <Award className="w-3.5 h-3.5" />
                        {st.certificatesCount} Thank-You e-Certificate{st.certificatesCount > 1 ? 's' : ''}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openStudentProfile(st.id)}
                      className="text-xs font-semibold text-slate-700 hover:text-slate-900"
                    >
                      View Profile
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActivePeerId(st.id);
                          setSubTab('messages');
                        }}
                        className="p-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                        aria-label={`Message ${st.fullName}`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>

                      {st.connectionStatus === 'accepted' ? (
                        <span className="text-xs font-semibold text-teal-700 px-2">Connected</span>
                      ) : st.connectionStatus === 'pending_sent' ? (
                        <span className="text-xs font-medium text-slate-500 px-2">Requested</span>
                      ) : st.connectionStatus === 'pending_received' && st.connectionId ? (
                        <button
                          type="button"
                          onClick={() => handleRespond(st.connectionId!, 'accepted')}
                          className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold"
                        >
                          Accept
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConnect(st.id)}
                          className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Connect
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CONNECTIONS TAB */}
      {subTab === 'connections' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 mb-4">Your Network & Requests</h2>
          {connections.length === 0 ? (
            <p className="text-sm text-slate-500">
              No connections yet. Discover seniors and peers in the Discover tab.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {connections.map((c) => {
                const isIncoming = c.recipient_id === user.id;
                const peerId = isIncoming ? String(c.requester_id) : String(c.recipient_id);
                const peerName = isIncoming ? String(c.requester_name) : String(c.recipient_name);
                const peerRole = isIncoming ? String(c.requester_role) : String(c.recipient_role);
                const peerCollege = isIncoming ? String(c.requester_college) : String(c.recipient_college);
                return (
                  <div key={String(c.id)} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{peerName}</p>
                      <p className="text-xs text-slate-500">
                        {peerRole === 'senior' ? 'Senior' : 'Junior'}
                        {peerCollege ? ` · ${peerCollege}` : ''}
                        {' · '}
                        <span className="capitalize">{String(c.status)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.status === 'pending' && isIncoming && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRespond(String(c.id), 'accepted')}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" /> Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespond(String(c.id), 'rejected')}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {c.status === 'accepted' && (
                        <button
                          type="button"
                          onClick={() => {
                            setActivePeerId(peerId);
                            setSubTab('messages');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                        >
                          Message
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MESSAGES TAB */}
      {subTab === 'messages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-white border border-slate-200 rounded-xl overflow-hidden min-h-[460px]">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 p-4">
            <h2 className="font-display text-sm font-bold text-slate-900 mb-3">Conversations</h2>
            {threads.length === 0 ? (
              <p className="text-xs text-slate-500">
                No conversations yet. Select any student from Discover to send a private message.
              </p>
            ) : (
              <div className="space-y-1">
                {threads.map((t) => (
                  <button
                    key={String(t.peerId)}
                    type="button"
                    onClick={() => setActivePeerId(String(t.peerId))}
                    className={`w-full text-left p-3 rounded-lg transition-colors ${
                      activePeerId === t.peerId ? 'bg-blue-50 border border-blue-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {String(t.peerName)}
                      </span>
                      {Number(t.unreadCount) > 0 && (
                        <span className="text-xs font-bold text-blue-700 tabular-nums">
                          {String(t.unreadCount)} new
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{String(t.lastMessage)}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 flex flex-col justify-between p-4">
            {!activePeerId ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                Select a conversation or start a message from the student directory.
              </div>
            ) : (
              <>
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-sm text-slate-900">
                      {String(activePeerInfo?.full_name || 'Student')}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activePeerInfo?.role === 'senior' ? 'Senior' : 'Junior'}
                      {activePeerInfo?.college_name ? ` · ${String(activePeerInfo.college_name)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBlockUser(activePeerId)}
                    className="text-xs text-red-600 hover:underline font-medium"
                  >
                    Block user
                  </button>
                </div>

                <div className="flex-1 py-4 space-y-3 overflow-y-auto max-h-[320px]">
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-8">
                      Send your first message below.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const mine = m.sender_id === user.id;
                      return (
                        <div key={String(m.id)} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[78%] px-3.5 py-2.5 rounded-xl text-sm ${
                              mine ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-900'
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{String(m.body)}</p>
                            <p
                              className={`text-[11px] mt-1 tabular-nums ${
                                mine ? 'text-blue-200' : 'text-slate-500'
                              }`}
                            >
                              {new Date(String(m.created_at)).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="pt-3 border-t border-slate-100 flex gap-2">
                  <input
                    type="text"
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* MENTORSHIP TAB */}
      {subTab === 'mentorship' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Publish availability (Seniors) + Browse slots */}
          <div className="lg:col-span-6 space-y-5">
            {user.role === 'senior' && (
              <form
                onSubmit={handleCreateSlot}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-slate-900">
                  Publish Mentor Availability
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newSlotDay}
                    onChange={(e) => setNewSlotDay(e.target.value)}
                    placeholder="Day (e.g. Saturday)"
                    required
                    className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                  <input
                    type="text"
                    value={newSlotTime}
                    onChange={(e) => setNewSlotTime(e.target.value)}
                    placeholder="Time window"
                    required
                    className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={newSlotTopic}
                    onChange={(e) => setNewSlotTopic(e.target.value)}
                    placeholder="Topic (e.g. 1st Sem C & DSA)"
                    required
                    className="col-span-2 h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                  <select
                    value={newSlotMode}
                    onChange={(e) => setNewSlotMode(e.target.value)}
                    className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="Online">Online</option>
                    <option value="On Campus">On Campus</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Slot
                </button>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-base font-bold text-slate-900 mb-3">
                Available Mentorship Slots
              </h2>
              {slots.length === 0 ? (
                <p className="text-sm text-slate-500">No mentor availability slots published yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {slots.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{s.topic}</p>
                        <p className="text-xs text-slate-500">
                          {s.senior_name} · {s.day_label} · {s.time_window} · {s.mode}
                        </p>
                      </div>
                      {s.senior_id === user.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteSlot(s.id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                          aria-label="Remove slot"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openStudentProfile(s.senior_id)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Book
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bookings list */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-base font-bold text-slate-900 mb-3">
              Mentorship Sessions
            </h2>
            {bookings.length === 0 ? (
              <p className="text-sm text-slate-500">
                No mentorship bookings yet. Open any senior&apos;s profile to book a session.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <div key={String(b.id)} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900">{String(b.topic)}</span>
                      <span className="text-xs font-semibold capitalize text-blue-700">
                        {String(b.status)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Mentor: {String(b.senior_name)} · Mentee: {String(b.junior_name)} ·{' '}
                      {String(b.scheduled_for)}
                    </p>
                    {Boolean(b.notes) && (
                      <p className="text-xs text-slate-600">{String(b.notes)}</p>
                    )}
                    <div className="flex gap-2 pt-1">
                      {b.senior_id === user.id && b.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleBookingStatus(String(b.id), 'confirmed')}
                          className="px-3 py-1 rounded-md bg-teal-700 text-white text-xs font-semibold"
                        >
                          Confirm
                        </button>
                      )}
                      {b.senior_id === user.id && b.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => handleBookingStatus(String(b.id), 'completed')}
                          className="px-3 py-1 rounded-md bg-blue-700 text-white text-xs font-semibold"
                        >
                          Mark Completed
                        </button>
                      )}
                      {(b.status === 'pending' || b.status === 'confirmed') && (
                        <button
                          type="button"
                          onClick={() => handleBookingStatus(String(b.id), 'cancelled')}
                          className="px-3 py-1 rounded-md border border-slate-300 text-slate-600 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STUDENT PROFILE & BOOKING MODAL */}
      {selectedProfile && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {selectedProfile.student.fullName}
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  {selectedProfile.student.role === 'senior' ? 'Senior Mentor' : 'Junior Student'}
                  {selectedProfile.student.badges?.includes('Helpful Senior') ? ' · Helpful Senior' : ''}
                  {selectedProfile.student.academicYear ? ` · ${selectedProfile.student.academicYear}` : ''}
                  {selectedProfile.student.department ? ` · ${selectedProfile.student.department}` : ''}
                  {selectedProfile.student.collegeName ? ` · ${selectedProfile.student.collegeName}` : ''}
                  {typeof selectedProfile.student.thankYouCount === 'number' && selectedProfile.student.thankYouCount > 0
                    ? ` · ${selectedProfile.student.thankYouCount} thank-yous`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedProfile.student.bio && (
              <p className="text-sm text-slate-700">{selectedProfile.student.bio}</p>
            )}

            {selectedProfile.student.skills.length > 0 && (
              <p className="text-xs text-slate-600">
                Skills: {selectedProfile.student.skills.join(' · ')}
              </p>
            )}

            {/* Portfolio */}
            {selectedProfile.student.portfolio && selectedProfile.student.portfolio.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <h3 className="text-sm font-bold text-slate-900">Projects & Internships</h3>
                {selectedProfile.student.portfolio.map((item: PortfolioItem) => {
                  const link = safeUrl(item.link);
                  return (
                    <div key={item.id} className="p-3 rounded-lg border border-slate-200">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                        <span className="text-xs text-slate-500 capitalize">{item.type}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.organization}
                        {item.duration ? ` · ${item.duration}` : ''}
                      </p>
                      <p className="text-xs text-slate-700 mt-1">{item.description}</p>
                      {link && (
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline mt-1.5"
                        >
                          View link <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Thank-You Certificates */}
            {selectedProfile.student.certificates && selectedProfile.student.certificates.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Mentoring Badges & Thank-You Certificates
                </h3>
                <div className="space-y-2">
                  {selectedProfile.student.certificates.map((cert) => (
                    <div key={cert.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>{cert.badge_type}</span>
                        <span className="font-mono-tabular text-amber-700">+{cert.points_awarded} pts</span>
                      </div>
                      <p className="text-slate-600 mt-0.5">
                        Awarded by {cert.junior_name}
                        {cert.doubt_subject ? ` · ${cert.doubt_subject}` : ''}
                        {cert.include_certificate ? ` · Cert ${cert.certificate_code}` : ''}
                      </p>
                      {cert.thank_note && <p className="text-slate-700 italic mt-1">&ldquo;{cert.thank_note}&rdquo;</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Mentorship Booking Form */}
            {selectedProfile.student.role === 'senior' && (
              <form
                onSubmit={handleBookMentorship}
                className="pt-3 border-t border-slate-200 space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-blue-700" />
                  Book a Mentorship Session
                </h3>
                {selectedProfile.student.mentorSlots?.length > 0 && (
                  <select
                    value={selectedSlotId}
                    onChange={(e) => {
                      setSelectedSlotId(e.target.value);
                      const found = selectedProfile.student.mentorSlots.find((s) => s.id === e.target.value);
                      if (found) setBookingTopic(found.topic);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Choose an availability slot (optional)</option>
                    {selectedProfile.student.mentorSlots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.day_label} · {s.time_window} ({s.topic})
                      </option>
                    ))}
                  </select>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={bookingTopic}
                    onChange={(e) => setBookingTopic(e.target.value)}
                    placeholder="Topic (e.g. Exam prep, VLSI roadmap)"
                    className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    placeholder="Preferred date & time (e.g. Sat 5 PM)"
                    className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <textarea
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  rows={2}
                  placeholder="Optional questions or goals for the session..."
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm"
                />
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleBlockUser(selectedProfile.student.id)}
                      className="text-xs text-red-600 hover:underline font-medium"
                    >
                      Block
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportTargetId(selectedProfile.student.id)}
                      className="text-xs text-slate-600 hover:underline font-medium flex items-center gap-1"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" /> Report
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
                  >
                    Request Session
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* REPORT MODAL */}
      {reportTargetId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-slate-900">Report Student</h3>
            <textarea
              required
              minLength={5}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              rows={3}
              placeholder="Describe the concern or guideline violation..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTargetId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
