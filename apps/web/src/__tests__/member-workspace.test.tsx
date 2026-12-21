import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MemberWorkspace from '@/components/member/MemberWorkspace';

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  readPortalData: vi.fn(),
  runPortalAction: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  bffAuth: { me: mocks.me, logout: vi.fn() },
  extractErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'request failed',
}));
vi.mock('@/lib/portal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/portal')>();
  return { ...actual, readPortalData: mocks.readPortalData, runPortalAction: mocks.runPortalAction };
});

const member = (enrollment_status = 'approved_active') => ({
  user: { id: 'm1', full_name: 'Amina Member', role: 'member' },
  enrollment_status,
  fertility_module_enabled: true,
});

beforeEach(() => {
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

describe('member workspace', () => {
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

  it('renders the active fasting timer from the API session envelope', async () => {
    mocks.me.mockResolvedValue(member());
    mocks.readPortalData.mockImplementation(async (path: string) => path.includes('fasting/active')
      ? { session: { id: 'fast-1', started_at: new Date().toISOString(), target_hours: 16 } }
      : { items: [] });
    render(<MemberWorkspace />);
    expect(await screen.findByRole('timer')).toHaveTextContent('Elapsed');
    expect(screen.getByRole('button', { name: 'End fast' })).toHaveAttribute('data-action', 'fasting.stop');
  });

  it('exposes planned meal, search, household, scheduler, themes, reports, privacy and optional fertility features', async () => {
    mocks.me.mockResolvedValue(member());
    render(<MemberWorkspace />);
    expect(await screen.findByText("Today's planned meals")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Meals & schedule' }));
    expect(await screen.findByText('Food search & meal logging')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute('data-action', 'food.search');
    expect(screen.getByRole('button', { name: 'Create household' })).toHaveAttribute('data-action', 'household.create');
    expect(screen.getByRole('button', { name: 'Save weekly schedule' })).toHaveAttribute('data-action', 'weekly_plan.upsert');
    fireEvent.click(screen.getByRole('tab', { name: 'Weekly progress' }));
    expect(await screen.findByText('12-week learning themes')).toBeInTheDocument();
    expect(screen.getByText(/Progress charts/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Care & reports' }));
    expect(await screen.findByText('Released progress reports')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Privacy & fertility' }));
    expect(await screen.findByRole('button', { name: 'Request data export' })).toHaveAttribute('data-action', 'privacy.export_my_data');
    expect(screen.getByText('Optional fertility & cycle tracking')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save cycle entry' })).toHaveAttribute('data-action', 'fertility.log_cycle');
  });

  it('shows API loading, empty and retryable error states for member data', async () => {
    mocks.me.mockResolvedValue(member());
    let settle: ((value: unknown) => void) | undefined;
    mocks.readPortalData.mockImplementation((path: string) => path.includes('fasting/active') ? new Promise((resolve) => { settle = resolve; }) : Promise.resolve({ items: [] }));
    render(<MemberWorkspace />);
    expect(await screen.findByText('Loading fasting status…')).toBeInTheDocument();
    settle?.({ active: false });
    expect(await screen.findByText(/No active fast/)).toBeInTheDocument();
    mocks.readPortalData.mockRejectedValue(new Error('offline'));
    fireEvent.click(screen.getByRole('tab', { name: 'Meals & schedule' }));
    await waitFor(() => expect(screen.getByText('Could not load saved meals')).toBeInTheDocument());
    expect(screen.getAllByRole('button', { name: 'Retry' }).length).toBeGreaterThan(0);
  });
});
