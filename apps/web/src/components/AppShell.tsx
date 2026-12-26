'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell } from 'lucide-react';
import { bffAuth } from '@/lib/api';
import { BrandLogo } from '@/components/BrandLogo';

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
  title?: string;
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
  const [notificationsOpen, setNotificationsOpen] = useState(false);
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
    <div className="min-h-screen bg-[#F4F5F4] text-[#17211C] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:overflow-hidden lg:w-64 lg:flex-col lg:shrink-0 bg-[#144D36] text-[#FFFFFF] border-r border-[#0E3928]">
        <div className="shrink-0 px-6 py-6 border-b border-[#0E3928] bg-[#144D36]">
          <BrandLogo
            tone="dark"
            compact
            className="rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFFFFF]"
          />
        </div>

        <nav
          className="flex-1 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-4 py-5 space-y-1.5"
          aria-label="Primary navigation"
        >
          {navItems.map((item) => {
            const [itemPath, itemHash] = item.href.split('#');
            const active = pathname === itemPath && locationHash === (itemHash ? `#${itemHash}` : '');
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(event) => handleNavClick(event, item)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-between gap-3 px-3.5 py-3 rounded-[3px] text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#FFFFFF] ${
                  active
                    ? 'bg-[#FFFFFF] text-[#144D36]'
                    : 'bg-[#144D36] text-[#E3EFEA] hover:bg-[#0E3928] hover:text-[#FFFFFF]'
                }`}
              >
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-[3px] bg-[#18538A] text-[#FFFFFF]">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 p-4 m-4 rounded-[3px] bg-[#0E3928] border border-[#176B3E] space-y-2">
          <div className="text-xs font-semibold text-[#E3EFEA]">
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
        <header className="sticky top-0 z-20 bg-[#FFFFFF] border-b border-[#D2D6D4] px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden inline-flex items-center justify-center px-3 py-2 rounded-[3px] bg-[#EAECEB] text-xs font-semibold text-[#17211C] focus-visible:ring-2 focus-visible:ring-[#144D36]"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? 'Close' : 'Menu'}
              </button>
              <div className="min-w-0">
                {title ? <h1 className="text-lg sm:text-xl font-bold text-[#17211C] truncate">{title}</h1> : null}
                {subtitle ? (
                  <p className={title ? 'text-xs sm:text-sm text-[#47544D] truncate' : 'text-sm sm:text-base font-semibold text-[#17211C] truncate'}>
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              {activeUnit && onToggleUnit ? (
                <button
                  type="button"
                  onClick={onToggleUnit}
                  className="inline-flex items-center px-3 py-1.5 rounded-[3px] text-xs font-semibold bg-[#E3EFEA] text-[#0E3928] hover:bg-[#D4E7DE] focus-visible:ring-2 focus-visible:ring-[#144D36]"
                >
                  <span>{activeUnit === 'mmol_l' ? 'mmol/L' : 'mg/dL'}</span>
                </button>
              ) : null}

              {enrollmentStatus ? (
                <span
                  className={`hidden sm:inline-flex items-center text-xs font-semibold ${
                    enrollmentStatus === 'approved_active'
                      ? 'text-[#176B3E]'
                      : enrollmentStatus === 'pending_clinician_approval'
                        ? 'text-[#A65107]'
                        : 'text-[#47544D]'
                  }`}
                >
                  {enrollmentStatus.replaceAll('_', ' ')}
                </span>
              ) : null}

              {headerRight}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotificationsOpen((prev) => !prev)}
                  aria-label="Notifications"
                  aria-expanded={notificationsOpen}
                  className="inline-flex items-center justify-center p-2 rounded-[3px] border border-[#D2D6D4] bg-[#FFFFFF] text-[#17211C] hover:bg-[#EAECEB] focus-visible:ring-2 focus-visible:ring-[#144D36]"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                </button>
                {notificationsOpen ? (
                  <div className="absolute right-0 mt-2 w-64 rounded-[3px] border border-[#D2D6D4] bg-[#FFFFFF] p-3 z-30">
                    <p className="text-xs font-semibold text-[#17211C]">Notifications</p>
                    <p className="mt-1 text-xs text-[#47544D]">
                      No unread notifications. Clinician messages and released reports will appear here.
                    </p>
                  </div>
                ) : null}
              </div>

              {userName ? (
                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-[3px] border border-[#D2D6D4] bg-[#FFFFFF]">
                  <span className="text-xs font-semibold text-[#17211C]">{userName}</span>
                  {userRole ? (
                    <span className="text-xs font-semibold text-[#18538A] uppercase">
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
                className="inline-flex items-center px-3 py-1.5 rounded-[3px] border border-[#D2D6D4] text-xs font-semibold bg-[#FFFFFF] text-[#47544D] hover:bg-[#EAECEB] focus-visible:ring-2 focus-visible:ring-[#144D36] disabled:cursor-not-allowed disabled:bg-[#DFE2E0] disabled:text-[#68756E]"
              >
                <span>{loggingOut ? 'Signing out...' : 'Sign out'}</span>
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen ? (
            <nav
              className="lg:hidden mt-3 pt-3 border-t border-[#D2D6D4] grid grid-cols-1 sm:grid-cols-2 gap-2"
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
                    className={`flex min-h-11 items-center px-3 py-2.5 rounded-[3px] text-sm font-medium ${
                      active
                        ? 'bg-[#144D36] text-[#FFFFFF]'
                        : 'bg-[#F4F5F4] text-[#17211C] border border-[#D2D6D4]'
                    }`}
                  >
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
