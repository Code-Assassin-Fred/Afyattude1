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

vi.mock('next/font/google', () => ({
  Exo_2: () => ({ className: 'font-logo' }),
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
  isApiError: (error: unknown, status: number) =>
    (error as { status?: number } | null)?.status === status,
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
    expect(await screen.findByText('Fasting timer')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Start fast' })).toHaveAttribute('data-action', 'fasting.start');
    openMemberSection('journal');
    expect(await screen.findByRole('button', { name: 'Save journal entry' })).toHaveAttribute('data-action', 'journal.log_daily');
    openMemberSection('triage');
    expect(await screen.findByText(/No AI draft or recommendation is available here/)).toBeInTheDocument();
    expect(screen.queryByText('PRIVATE AI DRAFT')).not.toBeInTheDocument();
    expect(screen.queryByText('PRIVATE RECOMMENDATION')).not.toBeInTheDocument();
  });

  it('switches dashboard content and active sidebar item when a section is clicked', async () => {
    mocks.me.mockResolvedValue(member());
    render(<MemberWorkspace />);

    const progressLink = await screen.findByRole('link', { name: 'Progress' });
    fireEvent.click(progressLink);

    expect(await screen.findByRole('heading', { name: 'Progress charts' })).toBeInTheDocument();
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

  it('exposes the exact 9 member side menu items and section features', async () => {
    mocks.me.mockResolvedValue(member());
    render(<MemberWorkspace />);
    expect(await screen.findByText("Today's tasks")).toBeInTheDocument();
    const navigation = screen.getByRole('navigation', { name: 'Primary navigation' });
    for (const label of [
      'Home',
      'Daily Journal',
      'Meals',
      'Goals & Check-ins',
      'Progress',
      'Reports',
      'Ask / Triage',
      'Messages',
      'Profile & Settings',
    ]) {
      expect(navigation).toHaveTextContent(label);
    }
    expect(navigation).not.toHaveTextContent('Platform Hub');
    expect(navigation).not.toHaveTextContent('Clinician Console');
    expect(navigation).not.toHaveTextContent('Admin console');
    expect(screen.getByRole('link', { name: 'Meals' })).toHaveAttribute('href', '/member#meals');
    openMemberSection('meals');
    expect(await screen.findByText('Barcode scan or lookup')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Look up barcode' })).toHaveAttribute('data-action', 'food.lookup_barcode');
    expect(screen.getByRole('button', { name: 'Log meal' })).toHaveAttribute('data-action', 'meal_log.create_manual');
    fireEvent.click(screen.getByRole('tab', { name: 'Weekly plan & recipes' }));
    expect(screen.getByRole('button', { name: 'Add to weekly plan' })).toHaveAttribute('data-action', 'weekly_plan.upsert');
    openMemberSection('goals');
    expect(await screen.findByRole('heading', { name: 'Weekly check-in' })).toBeInTheDocument();
    expect(screen.queryByText('12-week learning themes')).not.toBeInTheDocument();
    openMemberSection('progress');
    expect(await screen.findByRole('heading', { name: 'Progress charts' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Health calculators' }));
    expect(screen.getByRole('heading', { name: 'Health calculators' })).toBeInTheDocument();
    expect(screen.queryByText('Risk scorecard')).not.toBeInTheDocument();
    openMemberSection('reports');
    expect(await screen.findByText('Approved weekly & monthly reports')).toBeInTheDocument();
    expect(screen.queryByText('Letter to your future self')).not.toBeInTheDocument();
    openMemberSection('settings');
    expect(await screen.findByRole('button', { name: 'Request data export' })).toHaveAttribute('data-action', 'privacy.export_my_data');
  });

  it('preserves member loading and retry states across sections', async () => {
    mocks.me.mockResolvedValue(member());
    let settle: ((value: unknown) => void) | undefined;
    mocks.readPortalData.mockImplementation((path: string) => path.includes('fasting/active') ? new Promise((resolve) => { settle = resolve; }) : Promise.resolve({ items: [] }));
    render(<MemberWorkspace />);
    expect(await screen.findByText('Loading fasting status…')).toBeInTheDocument();
    await act(async () => {
      settle?.({ active: false });
    });
    expect(await screen.findByText(/No active fast/)).toBeInTheDocument();
    openMemberSection('meals');
    expect(await screen.findByText('Barcode scan or lookup')).toBeInTheDocument();
    expect(mocks.readPortalData).not.toHaveBeenCalledWith('/v1/nutrition/saved-meals?scope=all');
    mocks.readPortalData.mockImplementation(async (path: string) => {
      if (path.includes('weekly-checkins/prefill')) throw new Error('offline');
      return { items: [] };
    });
    openMemberSection('goals');
    expect(await screen.findByText('Could not load weekly check-in prefill')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('redirects to /login when unauthenticated instead of showing an error screen', async () => {
    mocks.me.mockRejectedValue(new Error('Not authenticated'));
    render(<MemberWorkspace />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Could not load member workspace')).not.toBeInTheDocument();
  });
});
