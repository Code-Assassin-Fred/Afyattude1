import type { Metadata } from 'next';
import './globals.css';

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
      <body className="bg-[#FAF7F2] text-[#17211C] font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
