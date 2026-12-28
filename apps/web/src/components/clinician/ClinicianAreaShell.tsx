'use client';

import React from 'react';
import type { NavItem } from '@/components/AppShell';
import { StaffAreaShell, type StaffRole } from './shared';

export const CLINICIAN_ALLOWED_ROLES: ReadonlyArray<StaffRole> = ['clinician', 'coach', 'admin'];

export const CLINICIAN_NAV: NavItem[] = [
  { href: '/clinician', label: 'Dashboard', icon: 'clinician' },
  { href: '/clinician/triage', label: 'Triage Inbox', icon: 'triage' },
  { href: '/clinician/messages', label: 'Messages', icon: 'messages' },
  { href: '/clinician/members', label: 'Members', icon: 'users' },
  { href: '/clinician/reports', label: 'Reports', icon: 'reports' },
  { href: '/clinician/approvals', label: 'Approvals', icon: 'approvals' },
  { href: '/clinician/labs', label: 'Lab Follow-ups', icon: 'labs' },
  { href: '/clinician/settings', label: 'Settings', icon: 'settings' },
];

export function ClinicianAreaShell({ children }: { children: React.ReactNode }) {
  return (
    <StaffAreaShell
      areaName="Specialist portal"
      allowedRoles={CLINICIAN_ALLOWED_ROLES}
      title="Specialist portal"
      subtitle="Every AI draft is held here until a specialist confirms it."
      navItems={CLINICIAN_NAV}
    >
      {children}
    </StaffAreaShell>
  );
}
