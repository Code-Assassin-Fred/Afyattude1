import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MemberWorkspace from '@/components/member/MemberWorkspace';

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  replace: vi.fn(),
  readPortalData: vi.fn(),
  runPortalAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: mocks.replace, refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => window.location.pathname,
}));
vi.mock('@/lib/api', () => ({
  bffAuth: { me: mocks.me, logout: vi.fn() },
  extractErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'request failed',
  homeRouteFor: (session: { user: { role: string } }) =>
    session.user.role === 'admin' ? '/admin' : '/clinician',
}));
vi.mock('@/lib/portal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/portal')>();
  return { ...actual, readPortalData: mocks.readPortalData, runPortalAction: mocks.runPortalAction };
});

const member = (enrollment_status = 'approved_active') => ({
  user: { id: 'm1', full_name: 'Amina Member', role: 'member' },
  enrollment_status,
});

beforeEach(() => {
  window.history.replaceState(null, '', '/member');
  vi.clearAllMocks();
  mocks.runPortalAction.mockResolvedValue({ data: {} });
  mocks.readPortalData.mockImplementation(async (path: string) => {
    if (path.includes('triage/my-requests')) return { items: [] };
    if (path.includes('future-self-letter')) return {};
    if (path.includes('scorecard')) return {};
    if (path.includes('weekly-checkins/prefill')) return {};
    return { items: [] };
  });
});

function openMemberSection(section: string) {
  act(() => {
    window.location.hash = section === 'today' ? '' : `#${section}`;
    window.dispatchEvent(new Event('hashchange'));
  });
}

describe('member workspace', () => {
  it('redirects staff to their role-specific workspace', async () => {
    mocks.me.mockResolvedValue({
      user: { id: 'a1', full_name: 'Platform Admin', role: 'admin' },
      enrollment_status: 'approved_active',
    });

    render(<MemberWorkspace />);

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/admin'));
    expect(screen.queryByText('Member access only')).not.toBeInTheDocument();
  });

  it('holds every daily feature behind the clinician approval gate', async () => {
    mocks.me.mockResolvedValue(member('pending_clinician_approval'));
    render(<MemberWorkspace />);
    expect(await screen.findByText('Approval pending')).toBeInTheDocument();
    expect(screen.getByText(/awaiting clinician approval/i)).toBeInTheDocument();
    expect(screen.queryByText('Daily check-in')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start fast' })).not.toBeInTheDocument();
  });

  it('covers fasting, daily check-in and keeps AI triage drafts hidden from members', async () => {
    mocks.me.mockResolvedValue(member());
    mocks.readPortalData.mockImplementation(async (path: string) => {
      if (path.includes('triage/my-requests')) {
        return { items: [{ id: 't1', clinician_status: 'pending_clinician_review', ai_draft_assessment: 'PRIVATE AI DRAFT', ai_draft_recommendations: 'PRIVATE RECOMMENDATION' }] };
      }
      if (path.includes('fasting/active')) return { active: false };
      return { items: [] };
    });
    render(<MemberWorkspace />);
    expect(await screen.findByText('Fasting window')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Start fast' })).toHaveAttribute('data-action', 'fasting.start');
    expect(screen.getByRole('button', { name: 'Save check-in' })).toHaveAttribute('data-action', 'journal.log_daily');
    expect(await screen.findByText(/No AI draft or recommendation is available here/)).toBeInTheDocument();
    expect(screen.queryByText('PRIVATE AI DRAFT')).not.toBeInTheDocument();
    expect(screen.queryByText('PRIVATE RECOMMENDATION')).not.toBeInTheDocument();
  });

  it('switches dashboard content and active sidebar item when a section is clicked', async () => {
    mocks.me.mockResolvedValue(member());
    render(<MemberWorkspace />);

    const progressLink = await screen.findByRole('link', { name: 'Weekly progress' });
    fireEvent.click(progressLink);

    expect(await screen.findByText(/Progress charts/)).toBeInTheDocument();
    expect(progressLink).toHaveAttribute('aria-current', 'page');
    expect(window.location.hash).toBe('#progress');
  });

  it('renders the active fasting timer from the API session envelope', async () => {
    mocks.me.mockResolvedValue(member());
    mocks.readPortalData.mockImplementation(async (path: string) => path.includes('fasting/active')
      ? { session: { id: 'fast-1', started_at: new Date().toISOString(), target_hours: 16 } }
      : { items: [] });
    render(<MemberWorkspace />);
    expect(await screen.findByRole('timer')).toHaveTextContent('Elapsed');
    expect(screen.getByRole('button', { name: 'End fast' })).toHaveAttribute('data-action', 'fasting.stop');
  });

  it('exposes meal logging and planned meals without personal or household meal features', async () => {
    mocks.me.mockResolvedValue(member());
    render(<MemberWorkspace />);
    expect(await screen.findByText("Today's planned meals")).toBeInTheDocument();
    const navigation = screen.getByRole('navigation', { name: 'Primary navigation' });
    expect(navigation).toHaveTextContent('Today');
    expect(navigation).not.toHaveTextContent('Platform Hub');
    expect(navigation).not.toHaveTextContent('Clinician Console');
    expect(navigation).not.toHaveTextContent('Admin console');
    expect(screen.getByRole('link', { name: 'Meals' })).toHaveAttribute('href', '/member#meals');
    openMemberSection('meals');
    expect(await screen.findByText('Food search & meal logging')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute('data-action', 'food.search');
    expect(screen.getByRole('button', { name: 'Log meal' })).toHaveAttribute('data-action', 'meal_log.create_manual');
    expect(screen.queryByText('Personal & household meals')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create household' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save meal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save weekly schedule' })).not.toBeInTheDocument();
    openMemberSection('progress');
    expect(await screen.findByText('12-week learning themes')).toBeInTheDocument();
    expect(screen.getByText(/Progress charts/)).toBeInTheDocument();
    openMemberSection('care');
    expect(await screen.findByText('Released progress reports')).toBeInTheDocument();
    openMemberSection('privacy');
    expect(await screen.findByRole('button', { name: 'Request data export' })).toHaveAttribute('data-action', 'privacy.export_my_data');
    expect(screen.queryByText(/fertility|PCOS|cycle/i)).not.toBeInTheDocument();
  });

  it('preserves member loading and retry states without requesting saved meals', async () => {
    mocks.me.mockResolvedValue(member());
    let settle: ((value: unknown) => void) | undefined;
    mocks.readPortalData.mockImplementation((path: string) => path.includes('fasting/active') ? new Promise((resolve) => { settle = resolve; }) : Promise.resolve({ items: [] }));
    render(<MemberWorkspace />);
    expect(await screen.findByText('Loading fasting status…')).toBeInTheDocument();
    settle?.({ active: false });
    expect(await screen.findByText(/No active fast/)).toBeInTheDocument();
    openMemberSection('meals');
    expect(await screen.findByText('Food search & meal logging')).toBeInTheDocument();
    expect(mocks.readPortalData).not.toHaveBeenCalledWith('/v1/nutrition/saved-meals?scope=all');
    mocks.readPortalData.mockImplementation(async (path: string) => {
      if (path.includes('weekly-themes')) throw new Error('offline');
      return { items: [] };
    });
    openMemberSection('progress');
    expect(await screen.findByText('Could not load weekly themes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
