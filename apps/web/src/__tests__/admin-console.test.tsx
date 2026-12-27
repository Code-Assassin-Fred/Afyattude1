import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminConsole from '@/components/admin/AdminConsole';
import { AppShell, type NavItem } from '@/components/AppShell';

vi.mock('next/font/google', () => ({
  Exo_2: () => ({ className: 'exo-2' }),
}));

const mocks = vi.hoisted(() => ({ readPortalData: vi.fn(), runPortalAction: vi.fn() }));
vi.mock('@/lib/portal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/portal')>();
  return { ...actual, readPortalData: mocks.readPortalData, runPortalAction: mocks.runPortalAction };
});

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  vi.clearAllMocks();
  mocks.runPortalAction.mockResolvedValue({ data: { id: 'cfg-1' } });
  mocks.readPortalData.mockImplementation(async (path: string) => {
    if (path.includes('platform-overview')) return { total_members: 10, pending_approvals: 2, active_members: 8, urgent_triage_open: 1, reports_pending_review: 3 };
    if (path.includes('admin/users')) {
      return {
        items: [
          { id: 'u-1', full_name: 'Jane Admin', email: 'jane@afyattude.co.ke', phone: '+254700000001', role: 'admin', account_status: 'active' },
          { id: 'u-2', full_name: 'John Member', email: 'john@afyattude.co.ke', phone: '+254700000002', role: 'member', account_status: 'deactivated' },
        ],
      };
    }
    if (path.includes('ai-provider-configs')) return { configs: [] };
    return { items: [] };
  });
});

function openPanel(panel: string) {
  act(() => {
    window.location.hash = `#${panel}`;
    window.dispatchEvent(new Event('hashchange'));
  });
}

describe('admin console', () => {
  it('renders platform KPIs and users table with account create, update and status controls', async () => {
    render(<AdminConsole />);
    expect(await screen.findByText('Platform overview')).toBeInTheDocument();
    openPanel('users');
    expect(await screen.findByText('Jane Admin')).toBeInTheDocument();
    expect(screen.getByText('John Member')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deactivate' })).toHaveAttribute('data-action', 'admin.user_toggle_active');
    expect(screen.getByRole('button', { name: 'Reactivate' })).toHaveAttribute('data-action', 'admin.user_toggle_active');
    expect(screen.getAllByRole('button', { name: 'Reset password' })[0]).toHaveAttribute('data-action', 'auth.request_password_reset');

    fireEvent.click(screen.getByRole('tab', { name: 'Create or update account' }));
    expect(await screen.findByRole('button', { name: 'Save account' })).toHaveAttribute('data-action', 'admin.user_upsert');

    fireEvent.click(screen.getByRole('tab', { name: 'Account access & status' }));
    expect(await screen.findByLabelText('User ID')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deactivate' })).toHaveAttribute('data-action', 'admin.user_toggle_active');
    expect(screen.getByRole('button', { name: 'Reactivate' })).toHaveAttribute('data-action', 'admin.user_toggle_active');
  });

  it('switches admin panels and active sidebar links on click', async () => {
    window.history.replaceState(null, '', '/admin');
    const navItems: NavItem[] = [
      { href: '/admin', label: 'Overview', icon: 'home' },
      { href: '/admin#users', label: 'User management', icon: 'member' },
    ];
    render(
      <AppShell title="Admin console" navItems={navItems}>
        <AdminConsole />
      </AppShell>,
    );

    const brandLink = screen.getByRole('link', { name: 'Afyattude home' });
    expect(brandLink.querySelector('svg')).toBeInTheDocument();

    const usersLink = screen.getByRole('link', { name: 'User management' });
    fireEvent.click(usersLink);

    expect(await screen.findByText('Create or update account')).toBeInTheDocument();
    expect(usersLink).toHaveAttribute('aria-current', 'page');
    expect(window.location.hash).toBe('#users');

    const overviewLink = screen.getByRole('link', { name: 'Overview' });
    fireEvent.click(overviewLink);
    expect(await screen.findByText('Platform overview')).toBeInTheDocument();
    expect(overviewLink).toHaveAttribute('aria-current', 'page');
  });

  it('has four independent provider slots for each of the four workloads and never asks for secrets', async () => {
    render(<AdminConsole />);
    openPanel('ai');
    expect(await screen.findByText('Independent AI workload settings')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-config-key]')).toHaveLength(16);
    expect(screen.getAllByRole('button', { name: 'Save settings' })).toHaveLength(16);
    expect(screen.getAllByLabelText('API key environment variable')).toHaveLength(16);
    expect(screen.queryByLabelText(/API key$/i)).not.toBeInTheDocument();
    expect(screen.getAllByDisplayValue('OPENAI_API_KEY')).toHaveLength(4);
    expect(screen.getAllByDisplayValue('DEEPSEEK_API_KEY')).toHaveLength(4);
    expect(screen.getAllByDisplayValue('ANTHROPIC_API_KEY')).toHaveLength(4);
    expect(screen.getAllByDisplayValue('GOOGLE_AI_API_KEY')).toHaveLength(4);
    expect(screen.getAllByRole('button', { name: 'Save settings' })[0]).toHaveAttribute(
      'data-action',
      'admin.ai_provider_config_upsert',
    );
  });

  it('supports append-only audit and consent inspection without meal plans', async () => {
    render(<AdminConsole />);
    openPanel('consent');
    expect(await screen.findByText('Consent Records')).toBeInTheDocument();
    expect(screen.getByText('No consent records')).toBeInTheDocument();
    openPanel('audit');
    expect(await screen.findByText('Audit Log')).toBeInTheDocument();
    expect(screen.getByText('No audit records')).toBeInTheDocument();
  });

  it('renders a retryable error state when an admin resource fails', async () => {
    mocks.readPortalData.mockRejectedValue(new Error('backend unavailable'));
    render(<AdminConsole />);
    await waitFor(() => expect(screen.getByText('backend unavailable')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
