import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, Plus, Trash2, Check, X, ExternalLink, Award } from 'lucide-react';
import { apiRequest, safeUrl } from '../lib/api.ts';
import type { College, PortfolioItem, UserProfile } from '../types.ts';

interface TrustProfileViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Electronics & Communication (ECE)',
  'Electrical & Electronics (EEE)',
  'Information Science / IT',
  'Mechanical Engineering',
  'Civil Engineering',
  'Artificial Intelligence & Data Science',
  'Biotechnology / Chemical',
  'Other Engineering / Science',
];

const SKILL_OPTIONS = [
  'Python',
  'VLSI',
  'C',
  'Maths',
  'Java',
  'DSA',
  'React',
  'Embedded Systems',
  'CAD',
  'Machine Learning',
  'SQL',
  'Physics',
];

export const TrustProfileView: React.FC<TrustProfileViewProps> = ({ user, onUserUpdated }) => {
  const [subTab, setSubTab] = useState<'profile' | 'portfolio' | 'privacy' | 'trust'>('profile');
  const [colleges, setColleges] = useState<College[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [trustStatus, setTrustStatus] = useState<{
    hasPlatformModerator: boolean;
    blockedUsers: Array<Record<string, unknown>>;
    myVerifications: Array<Record<string, unknown>>;
    moderatorQueue: {
      pendingEvents: Array<Record<string, unknown>>;
      pendingVerifications: Array<Record<string, unknown>>;
      openReports: Array<Record<string, unknown>>;
    } | null;
  } | null>(null);

  // Profile fields
  const [fullName, setFullName] = useState(user.fullName);
  const [collegeId, setCollegeId] = useState(user.collegeId || '');
  const [customCollegeName, setCustomCollegeName] = useState('');
  const [department, setDepartment] = useState(user.department);
  const [academicYear, setAcademicYear] = useState(user.academicYear);
  const [semester, setSemester] = useState(user.semester);
  const [skills, setSkills] = useState<string[]>(user.skills);
  const [bio, setBio] = useState(user.bio);

  // Privacy fields
  const [profileVisibility, setProfileVisibility] = useState(user.profileVisibility);
  const [allowCrossCollegeDm, setAllowCrossCollegeDm] = useState(user.allowCrossCollegeDm);
  const [showAcademicDetails, setShowAcademicDetails] = useState(user.showAcademicDetails);
  const [showPortfolio, setShowPortfolio] = useState(user.showPortfolio);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Portfolio add
  const [pType, setPType] = useState<'project' | 'internship'>('project');
  const [pTitle, setPTitle] = useState('');
  const [pOrg, setPOrg] = useState('');
  const [pDuration, setPDuration] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pLink, setPLink] = useState('');

  // Verification request
  const [verType, setVerType] = useState<'college_student' | 'club_coordinator'>('college_student');
  const [verDetail, setVerDetail] = useState('');
  const [modPasscode, setModPasscode] = useState('');

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    const [colRes, meRes, trRes] = await Promise.all([
      apiRequest<{ colleges: College[] }>('/colleges'),
      apiRequest<{ user: UserProfile; portfolio: PortfolioItem[] }>('/auth/me'),
      apiRequest<{
        hasPlatformModerator: boolean;
        blockedUsers: Array<Record<string, unknown>>;
        myVerifications: Array<Record<string, unknown>>;
        moderatorQueue: {
          pendingEvents: Array<Record<string, unknown>>;
          pendingVerifications: Array<Record<string, unknown>>;
          openReports: Array<Record<string, unknown>>;
        } | null;
      }>('/trust/status'),
    ]);
    setColleges(colRes.colleges);
    setPortfolio(meRes.portfolio);
    setTrustStatus(trRes);
    onUserUpdated(meRes.user);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserProfile }>('/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          collegeId: customCollegeName.trim() ? undefined : collegeId,
          customCollegeName: customCollegeName.trim() || undefined,
          department,
          academicYear,
          semester,
          skills,
          bio,
          profileVisibility,
          allowCrossCollegeDm,
          showAcademicDetails,
          showPortfolio,
        }),
      });
      onUserUpdated(res.user);
      setCustomCollegeName('');
      setNotice('Settings saved.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const handleAddPortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/profile/portfolio', {
        method: 'POST',
        body: JSON.stringify({
          type: pType,
          title: pTitle,
          organization: pOrg,
          duration: pDuration,
          description: pDesc,
          link: pLink,
        }),
      });
      setPTitle('');
      setPOrg('');
      setPDuration('');
      setPDesc('');
      setPLink('');
      setNotice('Portfolio item added.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add portfolio item.');
    }
  };

  const handleDeletePortfolio = async (id: string) => {
    await apiRequest(`/profile/portfolio/${id}`, { method: 'DELETE' });
    loadAll();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  const handleVerificationRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/trust/verification-request', {
        method: 'POST',
        body: JSON.stringify({ requestType: verType, detail: verDetail }),
      });
      setVerDetail('');
      setNotice('Verification request submitted.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit verification.');
    }
  };

  const handleClaimModerator = async () => {
    setError('');
    try {
      await apiRequest('/trust/claim-moderator', {
        method: 'POST',
        body: JSON.stringify({ passcode: modPasscode }),
      });
      setNotice('Moderator role activated.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim moderator role.');
    }
  };

  const handleUnblock = async (targetUserId: string) => {
    await apiRequest('/trust/block', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
    loadAll();
  };

  const handleModerateVerification = async (id: string, decision: 'approved' | 'rejected') => {
    await apiRequest(`/trust/verification-request/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    });
    loadAll();
  };

  const handleModerateEvent = async (id: string, status: 'approved' | 'rejected') => {
    await apiRequest(`/events/${id}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll();
  };

  const handleResolveReport = async (id: string, status: 'reviewed' | 'dismissed') => {
    await apiRequest(`/trust/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll();
  };

  const toggleSkill = (sk: string) => {
    setSkills((prev) => (prev.includes(sk) ? prev.filter((s) => s !== sk) : [...prev, sk]));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Profile, Portfolio &amp; Trust Center
          </h1>
          <p className="text-sm text-slate-600">
            Manage academic details, projects/internships, privacy settings, college verification, and moderation.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              ['profile', 'Profile'],
              ['portfolio', 'Portfolio'],
              ['privacy', 'Privacy & Security'],
              ['trust', 'Trust & Moderation'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                subTab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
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

      {/* PROFILE TAB */}
      {subTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">{user.fullName}</h2>
              <p className="text-xs text-slate-500">
                {user.email} · {user.role === 'senior' ? 'Senior' : 'Junior'} · Verification:{' '}
                <span className="capitalize font-semibold">{user.verificationStatus}</span>
                {user.isCoordinator ? ' · Verified Coordinator' : ''}
                {user.isModerator ? ' · Platform Moderator' : ''}
              </p>
            </div>
            <div className="text-xs font-mono-tabular font-semibold text-amber-700 flex items-center gap-1">
              <Award className="w-4 h-4" /> {user.rewardPoints} pts
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">College</label>
              <select
                value={collegeId}
                onChange={(e) => setCollegeId(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">Select college</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Or type your college name (if not listed above)
            </label>
            <input
              type="text"
              value={customCollegeName}
              onChange={(e) => setCustomCollegeName(e.target.value)}
              placeholder="Type your college name"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">Select department</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Year</label>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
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
            <span className="block text-xs font-medium text-slate-700 mb-2">Skills</span>
            <div className="flex flex-wrap gap-2">
              {SKILL_OPTIONS.map((sk) => {
                const active = skills.includes(sk);
                return (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => toggleSkill(sk)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 ${
                      active
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-white border-slate-300 text-slate-700'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    {sk}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell peers what subjects, clubs, or projects you are focusing on..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            Save Profile
          </button>
        </form>
      )}

      {/* PORTFOLIO TAB */}
      {subTab === 'portfolio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddPortfolio}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">
              Add Project or Internship
            </h2>
            <select
              value={pType}
              onChange={(e) => setPType(e.target.value as 'project' | 'internship')}
              className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="project">Academic / Technical Project</option>
              <option value="internship">Internship / Research Role</option>
            </select>
            <input
              type="text"
              required
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
              placeholder="Title (e.g. Smart Energy Meter / SWE Intern)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={pOrg}
                onChange={(e) => setPOrg(e.target.value)}
                placeholder="Company or Lab"
                className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={pDuration}
                onChange={(e) => setPDuration(e.target.value)}
                placeholder="Duration (e.g. May–Jul 2026)"
                className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <input
              type="url"
              value={pLink}
              onChange={(e) => setPLink(e.target.value)}
              placeholder="GitHub / Demo URL (https://...)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <textarea
              required
              rows={3}
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              placeholder="What did you build or learn?"
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="w-full h-10 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add to Portfolio
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {portfolio.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                No portfolio items yet. Add your projects or internships to showcase on Senior Connect.
              </div>
            ) : (
              portfolio.map((item) => {
                const url = safeUrl(item.link);
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs text-slate-500 capitalize">
                        {item.type}
                        {item.organization ? ` · ${item.organization}` : ''}
                        {item.duration ? ` · ${item.duration}` : ''}
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                        {item.title}
                      </h3>
                      <p className="text-sm text-slate-700 mt-1">{item.description}</p>
                      {url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline mt-2"
                        >
                          Open Link <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePortfolio(item.id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                      aria-label="Delete item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PRIVACY & SECURITY TAB */}
      {subTab === 'privacy' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-700" /> Privacy Controls
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Who can discover your profile
              </label>
              <select
                value={profileVisibility}
                onChange={(e) =>
                  setProfileVisibility(
                    e.target.value as 'all_colleges' | 'my_college' | 'connections_only'
                  )
                }
                className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="all_colleges">All Colleges (Recommended for networking)</option>
                <option value="my_college">My College Only</option>
                <option value="connections_only">Accepted Connections Only</option>
              </select>
            </div>

            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
              <span className="text-sm text-slate-800">Allow cross-college direct messages</span>
              <input
                type="checkbox"
                checked={allowCrossCollegeDm}
                onChange={(e) => setAllowCrossCollegeDm(e.target.checked)}
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
              <span className="text-sm text-slate-800">Show department, year &amp; semester</span>
              <input
                type="checkbox"
                checked={showAcademicDetails}
                onChange={(e) => setShowAcademicDetails(e.target.checked)}
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
              <span className="text-sm text-slate-800">Show project &amp; internship portfolio</span>
              <input
                type="checkbox"
                checked={showPortfolio}
                onChange={(e) => setShowPortfolio(e.target.checked)}
              />
            </label>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
            >
              Save Privacy Settings
            </button>
          </form>

          <div className="lg:col-span-6 space-y-6">
            <form
              onSubmit={handleChangePassword}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">Change Password</h2>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (8+ characters)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Update Password
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-slate-900 mb-3">
                Blocked Accounts
              </h2>
              {!trustStatus?.blockedUsers.length ? (
                <p className="text-xs text-slate-500">You have not blocked any users.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {trustStatus.blockedUsers.map((b) => (
                    <div key={String(b.id)} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{String(b.full_name)}</p>
                        <p className="text-xs text-slate-500">{String(b.college_name || '')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnblock(String(b.blocked_id))}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TRUST & MODERATION TAB */}
      {subTab === 'trust' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleVerificationRequest}
              className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-700" />
                College Verification &amp; Coordinator Badge
              </h2>
              <p className="text-xs text-slate-600">
                Verify your student status or request a Verified Club Coordinator badge to publish campus events directly.
              </p>

              <select
                value={verType}
                onChange={(e) =>
                  setVerType(e.target.value as 'college_student' | 'club_coordinator')
                }
                className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="college_student">College Student Verification</option>
                <option value="club_coordinator">Verified Club Coordinator Badge</option>
              </select>

              <input
                type="text"
                required
                minLength={3}
                value={verDetail}
                onChange={(e) => setVerDetail(e.target.value)}
                placeholder={
                  verType === 'college_student'
                    ? 'USN / Roll Number & Department Reference'
                    : 'Club Name & Official Role (e.g. IEEE Chair)'
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />

              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
              >
                Submit Verification Request
              </button>

              {trustStatus && trustStatus.myVerifications.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Your Requests</p>
                  {trustStatus.myVerifications.map((vr) => (
                    <div key={String(vr.id)} className="text-xs flex items-center justify-between">
                      <span className="text-slate-700">
                        {vr.request_type === 'club_coordinator' ? 'Coordinator Badge' : 'Student ID'} ·{' '}
                        {String(vr.club_or_id_detail)}
                      </span>
                      <span className="capitalize font-semibold text-blue-700">
                        {String(vr.status)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>

            {/* Moderator claim or status */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Platform Moderation Access
              </h2>
              {user.isModerator ? (
                <p className="text-sm text-teal-700 font-medium">
                  Your account has Platform Moderator privileges to approve college verifications, coordinator badges, events, and reports.
                </p>
              ) : (
                <>
                  <p className="text-xs text-slate-600">
                    {trustStatus?.hasPlatformModerator
                      ? 'A platform moderator is active. Enter your configured moderator passcode if authorized.'
                      : 'No platform moderator is claimed yet. The first authorized administrator can claim moderation governance below.'}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={modPasscode}
                      onChange={(e) => setModPasscode(e.target.value)}
                      placeholder={
                        trustStatus?.hasPlatformModerator
                          ? 'Moderator passcode'
                          : 'Passcode (if configured) or leave blank for initial claim'
                      }
                      className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleClaimModerator}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Claim Moderator
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Moderator Governance Queue */}
          {trustStatus?.moderatorQueue && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Moderation &amp; Verification Queue
              </h2>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Pending Events */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Pending Events ({trustStatus.moderatorQueue.pendingEvents.length})
                  </h3>
                  {trustStatus.moderatorQueue.pendingEvents.length === 0 ? (
                    <p className="text-xs text-slate-500">No pending events.</p>
                  ) : (
                    trustStatus.moderatorQueue.pendingEvents.map((ev) => (
                      <div key={String(ev.id)} className="p-3 rounded-lg border border-slate-200 space-y-2">
                        <p className="text-sm font-semibold text-slate-900">{String(ev.title)}</p>
                        <p className="text-xs text-slate-500">
                          {String(ev.organizer_name)} · {String(ev.college_name)}
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleModerateEvent(String(ev.id), 'approved')}
                            className="px-2.5 py-1 rounded bg-teal-700 text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerateEvent(String(ev.id), 'rejected')}
                            className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <X className="w-3 h-3" /> Reject
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Pending Verifications */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Verification Requests ({trustStatus.moderatorQueue.pendingVerifications.length})
                  </h3>
                  {trustStatus.moderatorQueue.pendingVerifications.length === 0 ? (
                    <p className="text-xs text-slate-500">No pending verifications.</p>
                  ) : (
                    trustStatus.moderatorQueue.pendingVerifications.map((vr) => (
                      <div key={String(vr.id)} className="p-3 rounded-lg border border-slate-200 space-y-2">
                        <p className="text-sm font-semibold text-slate-900">{String(vr.full_name)}</p>
                        <p className="text-xs text-slate-500">
                          {vr.request_type === 'club_coordinator' ? 'Coordinator Badge' : 'Student Verification'} ·{' '}
                          {String(vr.college_name)}
                        </p>
                        <p className="text-xs text-slate-700">{String(vr.club_or_id_detail)}</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleModerateVerification(String(vr.id), 'approved')}
                            className="px-2.5 py-1 rounded bg-teal-700 text-white text-xs font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerateVerification(String(vr.id), 'rejected')}
                            className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Open Reports */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Safety Reports ({trustStatus.moderatorQueue.openReports.length})
                  </h3>
                  {trustStatus.moderatorQueue.openReports.length === 0 ? (
                    <p className="text-xs text-slate-500">No open safety reports.</p>
                  ) : (
                    trustStatus.moderatorQueue.openReports.map((rp) => (
                      <div key={String(rp.id)} className="p-3 rounded-lg border border-slate-200 space-y-2">
                        <p className="text-xs font-semibold text-slate-900">
                          {String(rp.target_type)} reported by {String(rp.reporter_name)}
                        </p>
                        <p className="text-xs text-slate-700">{String(rp.reason)}</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleResolveReport(String(rp.id), 'reviewed')}
                            className="px-2.5 py-1 rounded bg-blue-700 text-white text-xs font-semibold"
                          >
                            Mark Reviewed
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveReport(String(rp.id), 'dismissed')}
                            className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 text-xs font-semibold"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
