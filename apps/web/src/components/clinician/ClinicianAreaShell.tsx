'use client';

import React from 'react';
import type { NavItem } from '@/components/AppShell';
import { StaffAreaShell, type StaffRole } from './shared';

export const CLINICIAN_ALLOWED_ROLES: ReadonlyArray<StaffRole> = ['clinician', 'coach', 'admin'];

export const CLINICIAN_NAV: NavItem[] = [
  { href: '/clinician', label: 'Enrollment & Cohort', icon: 'clinician' },
  { href: '/clinician/triage', label: 'AI Triage Inbox', icon: 'onboarding' },
  { href: '/clinician/coaching', label: 'Coaching Copilot', icon: 'member' },
  { href: '/clinician/reports', label: 'Report Review', icon: 'home' },
];

export function ClinicianAreaShell({ children }: { children: React.ReactNode }) {
  return (
    <StaffAreaShell
      areaName="Clinician Workspace"
      allowedRoles={CLINICIAN_ALLOWED_ROLES}
      title="Clinician Workspace"
      subtitle="Every AI draft is held here until a clinician confirms it."
      navItems={CLINICIAN_NAV}
    >
      {children}
    </StaffAreaShell>
  );
}
