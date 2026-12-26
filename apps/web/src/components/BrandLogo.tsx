import Link from 'next/link';
import { Exo_2 } from 'next/font/google';

const logoFont = Exo_2({ subsets: ['latin'], weight: '900', style: 'italic' });

interface BrandLogoProps {
  tone?: 'dark' | 'light';
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ tone = 'dark', compact = false, className = '' }: BrandLogoProps) {
  const foreground = tone === 'dark' ? '#fff' : '#144D36';

  return (
    <Link
      href="/"
      aria-label="Afyattude home"
      className={`${logoFont.className} flex shrink-0 flex-col ${className}`}
    >
      <span
        aria-hidden="true"
        className={`flex items-end leading-none ${compact ? 'text-2xl' : 'text-3xl sm:text-4xl'}`}
      >
        <span className="text-[#48A915]">Afy</span>
        <svg
          viewBox="0 0 64 56"
          className={`mx-0.5 w-auto ${compact ? 'h-8' : 'h-10 sm:h-12'}`}
          fill="none"
        >
          <g stroke={foreground} strokeLinecap="round">
            <path d="M31 3C50 6 62 25 53 48" strokeWidth="4" />
            <path d="M39 1C54 4 63 15 63 30" strokeWidth="2" />
            <path d="M3 27C12 33 20 27 28 20C34 15 39 19 45 24" strokeWidth="5" />
            <path d="M28 22C33 33 42 44 53 49" strokeWidth="6" />
            <path d="M27 35C22 39 27 43 33 45C37 47 36 50 37 53" strokeWidth="5" />
          </g>
          <circle cx="20" cy="13" r="5" fill={foreground} />
        </svg>
        <span className="text-[#C62828]">ttude!</span>
      </span>
      <span
        aria-hidden="true"
        className={`mt-0.5 self-end leading-none tracking-wide ${
          tone === 'dark' ? 'text-white' : 'text-[#47544D]'
        } ${compact ? 'text-[8px]' : 'text-[9px] sm:text-[11px]'}`}
      >
        Your Path to Better Health
      </span>
    </Link>
  );
}
