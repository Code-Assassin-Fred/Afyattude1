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

  it('has a dropdown for each workload and frontier provider and never asks for secrets', async () => {
    render(<AdminConsole />);
    openPanel('ai');
    expect(await screen.findByText('AI provider & model routing')).toBeInTheDocument();
    expect(screen.getByLabelText('Workload scope')).toBeInTheDocument();
    expect(screen.getByLabelText('Frontier AI provider')).toBeInTheDocument();
    expect(screen.getByLabelText('API key environment variable')).toHaveValue('DEEPSEEK_API_KEY');
    expect(screen.queryByLabelText(/API key$/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save settings' })).toHaveAttribute(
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
