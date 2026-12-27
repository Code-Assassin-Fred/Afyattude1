import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Navbar from '@/components/Navbar';
import HowItWorks from '@/components/HowItWorks';
import HomePage from '@/app/page';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';

describe('single-page website', () => {
  it('describes the current app onboarding and member features', () => {
    render(<HowItWorks />);

    expect(screen.getByText('Clinician review')).toBeInTheDocument();
    expect(screen.getByText(/Sign up with Google or email/)).toBeInTheDocument();
    expect(screen.getByText(/daily programme tools open once your enrollment is approved/i)).toBeInTheDocument();
    expect(screen.getByText('With your care team')).toBeInTheDocument();
    expect(screen.getByText(/Log blood sugar, movement, hydration, sleep, mood and symptoms/)).toBeInTheDocument();
    expect(screen.getByText(/Set a weekly goal and complete a check-in/)).toBeInTheDocument();
    expect(screen.queryByText(/Add your markers|Write your letter|letter unlocks|Days 30, 60 and 90/i)).not.toBeInTheDocument();
  });

  it('renders the navbar and hero on the homepage', () => {
    render(<HomePage />);
    expect(screen.getByRole('heading', { name: 'Your Path to Better Health' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Our Approach' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Small moves. Big energy.' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Small moves. Big energy.' })).toHaveClass('bg-[#091405]');
    expect(screen.getByRole('heading', { name: 'Real people. Real change.' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Real people. Real change.' })).toHaveClass('text-black');
    expect(screen.getByRole('heading', { name: 'Schedule a Consultation' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Our partners' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Get in Touch' })).toBeInTheDocument();
    expect(screen.queryByText(/Sends through WhatsApp/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your Best Self-Care Starts Here' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Seven markers, one clear picture' })).not.toBeInTheDocument();
    expect(screen.getByText('Privacy Policy')).toBeInTheDocument();
    const siteFooter = screen.getByRole('contentinfo');
    expect(siteFooter).toHaveClass('bg-[#091405]');
    expect(screen.getByRole('navigation', { name: 'Footer' }).querySelector('ul')).toHaveClass('grid-cols-2');
    expect(
      screen.getByRole('heading', { name: 'Small moves. Big energy.' }).compareDocumentPosition(
        screen.getByRole('heading', { name: 'Real people. Real change.' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Real people. Real change.' }).compareDocumentPosition(
        screen.getByRole('heading', { name: 'Schedule a Consultation' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Schedule a Consultation' }).compareDocumentPosition(
        screen.getByRole('heading', { name: 'Our partners' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Our partners' }).compareDocumentPosition(
        screen.getByRole('heading', { name: 'Get in Touch' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Get in Touch' }).compareDocumentPosition(
        screen.getByRole('heading', { name: 'Your Best Self-Care Starts Here' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Your Best Self-Care Starts Here' }).compareDocumentPosition(siteFooter) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Unmasking Insulin Resistance' }).compareDocumentPosition(
        screen.getByRole('heading', { name: 'Our Approach' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    render(<Navbar />);
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getByRole('button', { name: 'Close menu' })).toBeVisible();
    expect(screen.getByRole('dialog', { name: 'Menu' })).toHaveClass('translate-x-0');
  });

  it('publishes only the homepage in the sitemap and keeps robots metadata current', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test');
    expect(sitemap().map((entry) => entry.url)).toEqual(['https://example.test/']);
    expect(robots().sitemap).toBe('https://example.test/sitemap.xml');
    vi.unstubAllEnvs();
  });
});
