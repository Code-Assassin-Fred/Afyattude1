import Link from 'next/link';
import { Container } from './ui';

const FOOTER_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/#about' },
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'Our method', href: '/method' },
  { label: 'Contact', href: '/#contact' },
  { label: 'FAQs', href: '/#faq' },
  { label: 'Get the app', href: '/#download' },
  { label: 'Book appointment', href: '/appointment' },
];

export function SiteFooter() {
  return (
    <footer className="mt-20 bg-[#091405] py-12 text-white">
      <Container>
        <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div>
            <p className="font-display text-2xl font-semibold">Afyattude</p>
            <p className="mt-2 max-w-xl leading-7">
              A 90-day, clinician-supervised wellness program focused on metabolic health and fertility wellness.
              Program information is pending final review.
            </p>
          </div>
          <nav aria-label="Footer">
            <ul className="grid grid-cols-2 gap-x-8 gap-y-4">
              {FOOTER_LINKS.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className="text-sm font-semibold hover:text-[#00D47A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="mt-10 flex flex-col gap-4 border-t border-white/20 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">© {new Date().getFullYear()} Afyattude. Information on this site is not medical advice.</p>
          <Link href="/privacy-policy" className="text-sm font-semibold underline underline-offset-4 hover:text-[#00D47A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            Privacy Policy
          </Link>
        </div>
      </Container>
    </footer>
  );
}
