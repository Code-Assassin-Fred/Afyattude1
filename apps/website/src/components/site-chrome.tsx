import Link from 'next/link';
import { Container } from './ui';
import { AndroidAppLinks, WebAppLoginButton } from './app-links';
import { NAV_ITEMS } from '@/lib/site-config';

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-card">
      <Container className="flex flex-wrap items-center justify-between gap-5 py-4">
        <Link href="/" className="font-display text-2xl font-bold text-primary" aria-label="Afyattude home">
          Afyattude
        </Link>
        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold">
          {NAV_ITEMS.map((item) => (
            <Link key={item.href} href={item.href} className="text-ink-primary hover:text-primary">
              {item.label}
            </Link>
          ))}
          <Link href="/download" className="text-ink-primary hover:text-primary">
            Download
          </Link>
        </nav>
        <WebAppLoginButton />
      </Container>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-20 bg-primary py-12 text-white">
      <Container className="grid gap-8 md:grid-cols-2 md:items-center">
        <div>
          <p className="font-display text-2xl font-semibold">Afyattude</p>
          <p className="mt-2 max-w-xl leading-7">
            A 90-day, clinician-supervised wellness program focused on metabolic health and fertility wellness.
            Program information is pending final review.
          </p>
        </div>
        <div className="space-y-4 md:justify-self-end">
          <AndroidAppLinks apkVariant="inverse" />
          <p className="text-sm">© {new Date().getFullYear()} Afyattude. Information on this site is not medical advice.</p>
        </div>
      </Container>
    </footer>
  );
}
