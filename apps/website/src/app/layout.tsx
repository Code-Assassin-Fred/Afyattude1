import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import { ConditionalSiteFooter } from '@/components/conditional-site-footer';
import { getSiteUrl } from '@/lib/site-config';

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: 'Afyattude | Metabolic and fertility wellness',
    template: '%s | Afyattude',
  },
  description:
    'Learn about Afyattude, a 90-day clinician-supervised wellness program focused on metabolic health and fertility wellness.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-white focus:px-4 focus:py-3">
          Skip to content
        </a>
        <Navbar />
        <main id="main-content">{children}</main>
        <ConditionalSiteFooter />
      </body>
    </html>
  );
}
