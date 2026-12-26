import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ClinicianWorkspace from '@/components/clinician/ClinicianWorkspace';

const mocks = vi.hoisted(() => ({ readPortalData: vi.fn(), runPortalAction: vi.fn() }));
vi.mock('@/lib/portal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/portal')>();
  return { ...actual, readPortalData: mocks.readPortalData, runPortalAction: mocks.runPortalAction };
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.runPortalAction.mockResolvedValue({ data: {} });
  mocks.readPortalData.mockImplementation(async (path: string) => {
    if (path.includes('triage/clinician-inbox')) return { items: [] };
    if (path.includes('coaching/drafts')) return { items: [] };
    if (path.includes('reports/clinician-queue')) return { items: [] };
    return { items: [] };
  });
});

describe('clinician workspace', () => {
  it('renders dashboard, members, lab follow-ups and PDF controls', async () => {
    mocks.readPortalData.mockImplementation(async (path: string) => path.includes('risk-flagged-cohort')
      ? { items: [{ id: 'member-1', full_name: 'Amina Member', risk_band: 'moderate' }] }
      : { items: [{ id: 'pending-1', full_name: 'New Member', enrollment_status: 'pending_clinician_approval' }] });
    const view = render(<ClinicianWorkspace />);
    expect(await screen.findByText('Enrollment approval queue')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveAttribute('data-action', 'enrollment.approve');
    expect(screen.getAllByText('Flagged members').length).toBeGreaterThan(0);
    view.unmount();

    const membersView = render(<ClinicianWorkspace section="members" />);
    fireEvent.click(await screen.findByText('Amina Member'));
    expect(await screen.findByText('Member wellness overlay')).toBeInTheDocument();
    expect(screen.getByText('Meal audit stream')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save protocol' })).toHaveAttribute('data-action', 'member.update_protocol');
    expect(screen.getByRole('button', { name: 'Generate consultation PDF' })).toHaveAttribute('data-action', 'consultation.export_pdf');
    membersView.unmount();

    render(<ClinicianWorkspace section="labs" />);
    expect(await screen.findByRole('button', { name: 'Schedule lab follow-up' })).toHaveAttribute('data-action', 'lab_followup.schedule');
  });

  it('allows clinician review, edit and rejection while keeping drafts held before action', async () => {
    mocks.readPortalData.mockResolvedValue({
      items: [{
        id: 'triage-1', symptoms_text: 'Dizziness', clinician_status: 'pending_clinician_review',
        is_urgent_red_flag: true, ai_draft_assessment: 'Held draft assessment',
        ai_draft_recommendations: 'Held recommendations',
      }],
    });
    render(<ClinicianWorkspace section="triage" />);
    expect((await screen.findAllByText('Held draft assessment')).length).toBeGreaterThan(0);
    expect(screen.getByText(/urgent red flag/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit & confirm' }));
    await waitFor(() => expect(mocks.runPortalAction).toHaveBeenCalledWith(
      'triage.clinician_review',
      expect.objectContaining({ triage_id: 'triage-1', clinician_status: 'edited_confirmed' }),
    ));
    expect(screen.getByRole('button', { name: 'Reject' })).toHaveAttribute('data-action', 'triage.clinician_review');
  });

  it('supports evidence-linked coaching and clinician-held report release', async () => {
    mocks.readPortalData.mockImplementation(async (path: string) => {
      if (path.includes('coaching/drafts')) return { drafts: [{ id: 'draft-1', draft_type: 'weekly_feedback', ai_draft_text: 'Consider a steady meal routine.', evidence_refs: [{ date: '2026-12-01', metric: 'check-in', log_id: 'log-1' }] }] };
      if (path.includes('reports/clinician-queue')) return { reports: [{ id: 'report-1', report_period: 'weekly', ai_narrative_draft: 'Held report text', computed_metrics: { glucose_delta: -0.2 } }] };
      return { items: [{ id: 'member-1', full_name: 'Amina Member' }] };
    });
    const view = render(<ClinicianWorkspace section="coaching" />);
    expect(await screen.findByText(/verification diff/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verify & send' })).toHaveAttribute('data-action', 'coach_draft.approve_send');
    view.unmount();
    render(<ClinicianWorkspace section="reports" />);
    expect(await screen.findByText('Held report text')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve & release' })).toHaveAttribute('data-action', 'report.clinician_approve_release');
  });

  it('provides loading, empty and error states', async () => {
    let reject: ((reason: Error) => void) | undefined;
    mocks.readPortalData.mockImplementation(() => new Promise((_resolve, rejectPromise) => { reject = rejectPromise; }));
    const { rerender } = render(<ClinicianWorkspace section="triage" />);
    expect(screen.getByText('Loading triage inbox…')).toBeInTheDocument();
    reject?.(new Error('temporarily unavailable'));
    expect(await screen.findByText('temporarily unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    mocks.readPortalData.mockResolvedValue({ items: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByText('Triage inbox is clear')).toBeInTheDocument());
  });
});
