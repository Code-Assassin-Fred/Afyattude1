import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Navbar from '@/components/Navbar';
import { ConditionalSiteFooter } from '@/components/conditional-site-footer';
import HomePage from '@/app/page';
import MethodPage from '@/app/method/page';
import FounderPage from '@/app/founder/page';
import HowItWorksPage from '@/app/how-it-works/page';
import StoriesPage from '@/app/stories/page';
import ContactPage from '@/app/contact/page';
import DownloadPage from '@/app/download/page';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';

describe('public website routes', () => {
  it.each([
    ['method', MethodPage, 'Insulin IQ: learn, track, and review together.'],
    ['founder', FounderPage, 'A founder profile that is still being verified.'],
    ['how it works', HowItWorksPage, 'A guided 90-day wellness journey.'],
    ['stories', StoriesPage, 'Stories will be shared only with permission.'],
    ['contact', ContactPage, 'Ask the Afyattude team a question.'],
    ['download', DownloadPage, 'Choose a verified way to get the app.'],
  ])('renders the %s page', (_name, Page, heading) => {
    render(<Page />);
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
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
    const siteFooter = screen.getByRole('contentinfo');
    expect(siteFooter).toHaveClass('bg-[#091405]');
    expect(screen.getByRole('navigation', { name: 'Footer' }).querySelector('ul')).toHaveClass('grid-cols-2');
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy-policy');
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

    const footer = render(<ConditionalSiteFooter />);
    expect(footer.container.querySelector('footer')).not.toBeInTheDocument();
  });

  it('keeps founder and story copy visibly pending without invented credentials or testimonials', () => {
    const { unmount } = render(<FounderPage />);
    expect(screen.getByText(/placeholder does not verify a job title/i)).toBeInTheDocument();
    expect(screen.queryByText(/\b(Dr\.|Coach)\b/)).not.toBeInTheDocument();
    unmount();

    render(<StoriesPage />);
    expect(screen.getByText(/Placeholder page/i)).toBeInTheDocument();
    expect(screen.getByText(/No member stories, quotations, or health outcomes/i)).toBeInTheDocument();
    expect(screen.getByText(/fictional member profiles, invented quotations, or fabricated patient results/i)).toBeInTheDocument();
  });

  it('publishes the seven content routes in sitemap and robots metadata', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test');
    expect(sitemap().map((entry) => entry.url)).toEqual([
      'https://example.test/',
      'https://example.test/method',
      'https://example.test/founder',
      'https://example.test/how-it-works',
      'https://example.test/stories',
      'https://example.test/contact',
      'https://example.test/download',
    ]);
    expect(robots().sitemap).toBe('https://example.test/sitemap.xml');
    vi.unstubAllEnvs();
  });
});
