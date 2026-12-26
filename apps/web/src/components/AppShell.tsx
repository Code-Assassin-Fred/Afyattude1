'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BookOpen,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  HeartPulse,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquareWarning,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { bffAuth } from '@/lib/api';

export interface NavItem {
  href: string;
  label: string;
  icon:
    | 'home'
    | 'onboarding'
    | 'member'
    | 'clinician'
    | 'admin'
    | 'journal'
    | 'meals'
    | 'goals'
    | 'progress'
    | 'reports'
    | 'triage'
    | 'messages'
    | 'settings'
    | 'users'
    | 'consent'
    | 'audit'
    | 'approvals'
    | 'labs';
  badge?: string;
}

interface AppShellProps {
  title: string;
  subtitle?: string;
  userName?: string;
  userRole?: string;
  enrollmentStatus?: string;
  activeUnit?: 'mmol_l' | 'mg_dl';
  onToggleUnit?: () => void;
  navItems: NavItem[];
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

function renderNavIcon(icon: NavItem['icon']) {
  switch (icon) {
    case 'home':
      return <Home className="h-4 w-4 shrink-0" />;
    case 'onboarding':
      return <ClipboardCheck className="h-4 w-4 shrink-0" />;
    case 'member':
      return <HeartPulse className="h-4 w-4 shrink-0" />;
    case 'clinician':
      return <LayoutDashboard className="h-4 w-4 shrink-0" />;
    case 'admin':
      return <SlidersHorizontal className="h-4 w-4 shrink-0" />;
    case 'journal':
      return <BookOpen className="h-4 w-4 shrink-0" />;
    case 'meals':
      return <Utensils className="h-4 w-4 shrink-0" />;
    case 'goals':
      return <Target className="h-4 w-4 shrink-0" />;
    case 'progress':
      return <TrendingUp className="h-4 w-4 shrink-0" />;
    case 'reports':
      return <FileText className="h-4 w-4 shrink-0" />;
    case 'triage':
      return <MessageSquareWarning className="h-4 w-4 shrink-0" />;
    case 'messages':
      return <MessageCircle className="h-4 w-4 shrink-0" />;
    case 'settings':
      return <Settings className="h-4 w-4 shrink-0" />;
    case 'users':
      return <Users className="h-4 w-4 shrink-0" />;
    case 'consent':
      return <ShieldCheck className="h-4 w-4 shrink-0" />;
    case 'audit':
      return <ClipboardList className="h-4 w-4 shrink-0" />;
    case 'approvals':
      return <CheckSquare className="h-4 w-4 shrink-0" />;
    case 'labs':
      return <FlaskConical className="h-4 w-4 shrink-0" />;
  }
}

export function AppShell({
  title,
  subtitle,
  userName,
  userRole,
  enrollmentStatus,
  activeUnit,
  onToggleUnit,
  navItems,
  headerRight,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [locationHash, setLocationHash] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const updateHash = () => setLocationHash(window.location.hash);
    updateHash();
    window.addEventListener('hashchange', updateHash);
    return () => window.removeEventListener('hashchange', updateHash);
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await bffAuth.logout();
      router.push('/login');
    } finally {
      setLoggingOut(false);
    }
  }

  function handleNavClick(event: React.MouseEvent<HTMLAnchorElement>, item: NavItem) {
    const [itemPath, itemHash] = item.href.split('#');
    if (pathname !== itemPath) return;
    event.preventDefault();
    window.location.hash = itemHash ? `#${itemHash}` : '';
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#17211C] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:w-64 lg:flex-col lg:shrink-0 bg-[#144D36] text-[#FFFFFF] border-r border-[#0E3928]">
        <div className="px-6 py-6 border-b border-[#0E3928]">
          <Link
            href="/"
            className="flex items-center gap-3 focus-visible:ring-2 focus-visible:ring-[#FFFFFF] rounded-md"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#9A4A1E] text-[#FFFFFF] font-bold text-lg">
              A
            </span>
            <div>
              <p className="text-base font-bold tracking-tight text-[#FFFFFF]">Afyattude</p>
              <p className="text-xs text-[#E3EFEA]">Metabolic Wellness</p>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1.5" aria-label="Primary navigation">
          {navItems.map((item) => {
            const [itemPath, itemHash] = item.href.split('#');
            const active = pathname === itemPath && locationHash === (itemHash ? `#${itemHash}` : '');
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(event) => handleNavClick(event, item)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-between gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#FFFFFF] ${
                  active
                    ? 'bg-[#FFFFFF] text-[#144D36]'
                    : 'bg-[#144D36] text-[#E3EFEA] hover:bg-[#0E3928] hover:text-[#FFFFFF]'
                }`}
              >
                <span className="flex items-center gap-3">
                  {renderNavIcon(item.icon)}
                  <span>{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-[#9A4A1E] text-[#FFFFFF]">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 m-4 rounded-xl bg-[#0E3928] border border-[#176B3E] space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#E3EFEA]">
            <ShieldCheck className="h-4 w-4 text-[#9FD3B6]" />
            <span>Kenya DPA 2019 Protected</span>
          </div>
          <p className="text-xs text-[#E3EFEA] leading-relaxed">
            Clinician-in-the-loop governance for every AI triage draft &amp; progress report.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-[#FFFFFF] border-b border-[#DFD6C7] px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden inline-flex items-center justify-center p-2 rounded-lg bg-[#FAF7F2] text-[#17211C] focus-visible:ring-2 focus-visible:ring-[#144D36]"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-[#17211C] truncate">{title}</h1>
                {subtitle ? (
                  <p className="text-xs sm:text-sm text-[#47544D] truncate">{subtitle}</p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {activeUnit && onToggleUnit ? (
                <button
                  type="button"
                  onClick={onToggleUnit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#E3EFEA] text-[#0E3928] hover:bg-[#D4E7DE] focus-visible:ring-2 focus-visible:ring-[#144D36]"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>{activeUnit === 'mmol_l' ? 'mmol/L' : 'mg/dL'}</span>
                </button>
              ) : null}

              {enrollmentStatus ? (
                <span
                  className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                    enrollmentStatus === 'approved_active'
                      ? 'bg-transparent text-[#176B3E] border-[#9FD3B6]'
                      : enrollmentStatus === 'pending_clinician_approval'
                        ? 'bg-transparent text-[#A65107] border-[#F2C57C]'
                        : 'bg-transparent text-[#47544D] border-[#D5CEC0]'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>{enrollmentStatus.replaceAll('_', ' ')}</span>
                </span>
              ) : null}

              {headerRight}

              {userName ? (
                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#DFD6C7] bg-transparent">
                  <span className="text-xs font-semibold text-[#17211C]">{userName}</span>
                  {userRole ? (
                    <span className="text-xs font-semibold text-[#9A4A1E] uppercase">
                      {userRole}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                data-action="auth.logout"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FFFFFF] text-[#47544D] hover:bg-[#F3EDE3] focus-visible:ring-2 focus-visible:ring-[#144D36] disabled:cursor-not-allowed disabled:bg-[#EAE2D6] disabled:text-[#68756E]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{loggingOut ? 'Signing out...' : 'Sign out'}</span>
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen ? (
            <nav
              className="lg:hidden mt-3 pt-3 border-t border-[#DFD6C7] grid grid-cols-1 sm:grid-cols-2 gap-2"
              aria-label="Mobile navigation"
            >
              {navItems.map((item) => {
                const [itemPath, itemHash] = item.href.split('#');
                const active = pathname === itemPath && locationHash === (itemHash ? `#${itemHash}` : '');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={(event) => {
                      handleNavClick(event, item);
                      setMobileMenuOpen(false);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-[#144D36] text-[#FFFFFF]'
                        : 'bg-[#FAF7F2] text-[#17211C] border border-[#DFD6C7]'
                    }`}
                  >
                    {renderNavIcon(item.icon)}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          ) : null}
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
