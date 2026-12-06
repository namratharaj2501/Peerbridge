import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Award,
  Calendar,
  MessageSquare,
  Briefcase,
  ShieldCheck,
  Menu,
  X,
  LogOut,
} from 'lucide-react';
import { apiRequest, setSessionToken } from './lib/api.ts';
import type { UserProfile } from './types.ts';
import { AuthFlow } from './components/AuthFlow.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { SeniorConnectView } from './components/SeniorConnectView.tsx';
import { AcademicHubView } from './components/AcademicHubView.tsx';
import { RewardsShowcase } from './components/RewardsShowcase.tsx';
import { EventsHubView } from './components/EventsHubView.tsx';
import { CommunityView } from './components/CommunityView.tsx';
import { OpportunitiesView } from './components/OpportunitiesView.tsx';
import { TrustProfileView } from './components/TrustProfileView.tsx';

type NavTab =
  | 'dashboard'
  | 'connect'
  | 'academic'
  | 'rewards'
  | 'events'
  | 'community'
  | 'opportunities'
  | 'trust';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'connect', label: 'Senior Connect', icon: Users },
  { id: 'academic', label: 'Academic Hub', icon: BookOpen },
  { id: 'rewards', label: 'Thank-You Rewards', icon: Award },
  { id: 'events', label: 'Events Hub', icon: Calendar },
  { id: 'community', label: 'Community', icon: MessageSquare },
  { id: 'opportunities', label: 'Opportunities', icon: Briefcase },
  { id: 'trust', label: 'Profile & Trust', icon: ShieldCheck },
];

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('academic');
  const [chatPeerId, setChatPeerId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ user: UserProfile }>('/auth/me')
      .then((res) => {
        if (active) {
          setUser(res.user);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setCheckingSession(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshUser = async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/auth/me');
      setUser(res.user);
    } catch {
      // Ignore transient error
    }
  };

  const handleLogOut = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session state even if network fails
    }
    setSessionToken(null);
    setUser(null);
    setActiveTab('academic');
    setChatPeerId(null);
    setMobileMenuOpen(false);
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">Loading PeerBridge...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthFlow
        onAuthenticated={(u) => {
          setUser(u);
          setActiveTab('academic');
        }}
      />
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const handleNavigate = (tab: string) => {
    if (NAV_ITEMS.some((n) => n.id === tab)) {
      setActiveTab(tab as NavTab);
      setMobileMenuOpen(false);
    }
  };

  const handleOpenChat = (peerId: string) => {
    setChatPeerId(peerId);
    setActiveTab('connect');
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-slate-200 shrink-0 justify-between">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-slate-200">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              PeerBridge
            </span>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 text-blue-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div>
            <p className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</p>
            <p className="text-xs text-slate-500 truncate">
              {user.role === 'senior' ? 'Senior' : 'Junior'}
              {user.collegeName ? ` · ${user.collegeName}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogOut}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (compact, single-row, max 15% mobile height) */}
        <header className="no-print h-14 sm:h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden font-display font-bold text-slate-900 whitespace-nowrap">
              PeerBridge
            </span>
            <span className="hidden lg:inline text-sm text-slate-500 whitespace-nowrap">
              Workspace / <strong className="text-slate-900 font-semibold">{currentNav.label}</strong>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate(activeTab === 'academic' ? 'rewards' : 'academic')}
              className="px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {activeTab === 'academic' ? 'View Certificates' : 'Ask a Doubt'}
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col justify-between p-4 z-10">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <span className="font-display text-lg font-bold text-slate-900">PeerBridge</span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2 text-slate-500"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="mt-3 space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                          active ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-700'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <p className="text-xs text-slate-600 truncate">
                  {user.fullName} · {user.role === 'senior' ? 'Senior' : 'Junior'}
                </p>
                <button
                  type="button"
                  onClick={handleLogOut}
                  className="w-full py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Log out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView user={user} onNavigate={handleNavigate} onOpenChat={handleOpenChat} />
          )}
          {activeTab === 'connect' && (
            <SeniorConnectView user={user} initialChatPeerId={chatPeerId} />
          )}
          {activeTab === 'academic' && (
            <AcademicHubView user={user} onUserRefresh={refreshUser} />
          )}
          {activeTab === 'rewards' && (
            <RewardsShowcase user={user} onNavigate={handleNavigate} />
          )}
          {activeTab === 'events' && <EventsHubView user={user} />}
          {activeTab === 'community' && <CommunityView user={user} />}
          {activeTab === 'opportunities' && <OpportunitiesView />}
          {activeTab === 'trust' && (
            <TrustProfileView user={user} onUserUpdated={(u) => setUser(u)} />
          )}
        </main>
      </div>
    </div>
  );
}
