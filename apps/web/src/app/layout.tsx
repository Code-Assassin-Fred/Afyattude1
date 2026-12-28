import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'Afyattude | Kenyan Metabolic & Insulin Wellness Platform',
  description:
    'Clinician-governed metabolic wellness, Kenyan nutrition tracking, fasting intelligence, and Kenya DPA compliant health care.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-[#F4F5F4] text-[#17211C] font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
