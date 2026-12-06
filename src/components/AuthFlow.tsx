import React, { useState } from 'react';
import { Eye, EyeOff, ArrowRight, Award, Users, Calendar } from 'lucide-react';
import { apiRequest, setSessionToken } from '../lib/api.ts';
import type { UserProfile, UserRole } from '../types.ts';

interface AuthFlowProps {
  onAuthenticated: (user: UserProfile) => void;
}

export const AuthFlow: React.FC<AuthFlowProps> = ({ onAuthenticated }) => {
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('junior');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          role,
        }),
      });
      setSessionToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Context Panel */}
      <div className="lg:col-span-6 bg-slate-900 text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div>
          <div className="flex items-center justify-between">
            <span className="font-display text-xl font-bold tracking-tight text-white">
              PeerBridge
            </span>
          </div>

          <div className="mt-10 lg:mt-16 max-w-lg">
            <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              Senior guidance, real campus events, and peer appreciation across colleges.
            </h1>
            <p className="mt-4 text-slate-300 text-base leading-relaxed">
              Ask first-semester doubts, get quick answers from verified seniors, send voluntary thank-you e-certificates, and discover cross-college hackathons.
            </p>
          </div>
        </div>

        <div className="mt-8 lg:mt-10 space-y-6">
          <div className="rounded-xl overflow-hidden border border-slate-700/80 aspect-video bg-slate-800">
            <img
              src="/src/assets/images/campus_mentorship_hero_1796540009122.jpg"
              alt="Students collaborating together inside a sunlit engineering library"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-sm">
            <div className="flex items-start gap-2.5 text-slate-200">
              <Users className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Multi-college senior-junior mentorship</span>
            </div>
            <div className="flex items-start gap-2.5 text-slate-200">
              <Award className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>Voluntary thank-you e-certificates</span>
            </div>
            <div className="flex items-start gap-2.5 text-slate-200">
              <Calendar className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Verified campus events &amp; team finder</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Create Account Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleCreateAccount} className="space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Create Account
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Join PeerBridge to ask doubts and connect with helpful seniors.
              </p>
            </div>

            {/* Field 1: Full name */}
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Ananya Kulkarni"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {/* Field 2: Email */}
            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {/* Field 3: Password (8+ chars, show/hide eye icon) */}
            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="8+ characters"
                  className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Field 4: I am a -> Junior (need help) or Senior (can help) */}
            <div>
              <span className="block text-sm font-medium text-slate-700 mb-2">
                I am a
              </span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole('junior')}
                  className={`p-3.5 rounded-lg border text-left transition-all min-h-[64px] ${
                    role === 'junior'
                      ? 'border-blue-700 bg-blue-50 text-blue-950 ring-1 ring-blue-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <div className="font-semibold text-sm">Junior</div>
                  <div className="text-xs text-slate-600 mt-0.5">need help</div>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('senior')}
                  className={`p-3.5 rounded-lg border text-left transition-all min-h-[64px] ${
                    role === 'senior'
                      ? 'border-blue-700 bg-blue-50 text-blue-950 ring-1 ring-blue-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <div className="font-semibold text-sm">Senior</div>
                  <div className="text-xs text-slate-600 mt-0.5">can help</div>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 px-5 mt-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold text-base transition-colors flex items-center justify-center gap-2"
            >
              {loading ? 'Creating account...' : 'Create Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
