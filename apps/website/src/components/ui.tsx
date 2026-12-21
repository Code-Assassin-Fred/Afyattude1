import Link from 'next/link';
import { useId, type ReactNode } from 'react';

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto w-full max-w-6xl px-5 sm:px-8', className)}>{children}</div>;
}

type ButtonVariant = 'primary' | 'accent' | 'outline' | 'inverse';

const BUTTON_BASE =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 py-3 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:outline-primary',
  accent: 'bg-accent text-accent-foreground hover:bg-accent-hover focus-visible:outline-accent',
  outline:
    'border-2 border-primary bg-card text-primary hover:bg-primary-soft focus-visible:outline-primary',
  inverse: 'bg-surface text-primary hover:bg-surface-muted focus-visible:outline-surface',
};

export function ButtonLink({
  href,
  children,
  variant = 'primary',
  external = false,
  className,
  download,
}: {
  href: string;
  children: ReactNode;
  variant?: ButtonVariant;
  external?: boolean;
  className?: string;
  download?: boolean;
}) {
  const classes = cx(BUTTON_BASE, BUTTON_VARIANTS[variant], className);
  if (external || download) {
    return (
      <a
        href={href}
        className={classes}
        {...(external ? { rel: 'noopener noreferrer' } : {})}
        {...(download ? { download: '' } : {})}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}

export function Eyebrow({ children, tone = 'accent' }: { children: ReactNode; tone?: 'accent' | 'primary' | 'inverse' }) {
  const color = tone === 'accent' ? 'text-accent' : tone === 'primary' ? 'text-primary' : 'text-[#F3D9C6]';
  return <p className={cx('text-sm font-semibold uppercase tracking-[0.14em]', color)}>{children}</p>;
}

/** Inner-page masthead: large display heading on a solid sand band. */
export function PageHero({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="border-b border-border bg-surface-subtle">
      <Container className="py-16 sm:py-20">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-4 max-w-3xl font-display text-4xl font-semibold leading-[1.1] text-ink-primary sm:text-5xl">
          {title}
        </h1>
        <div className="mt-6 max-w-2xl text-lg leading-8 text-ink-secondary">{intro}</div>
        {children}
      </Container>
    </section>
  );
}

export function MedicalDisclaimer({ className }: { className?: string }) {
  return (
    <aside
      aria-label="Medical disclaimer"
      className={cx('rounded-lg border border-info-border bg-info-surface p-5 text-sm leading-6 text-ink-primary', className)}
    >
      <p className="font-semibold text-info">Medical disclaimer</p>
      <p className="mt-1">
        Afyattude is a clinician-supervised wellness program. It does not replace diagnosis or treatment by your own
        doctor. Do not stop or change any medication, including insulin or diabetes tablets, without speaking to your
        doctor. Individual experiences vary. If you have chest pain, severe weakness, confusion or very high or low
        blood sugar, seek emergency care immediately.
      </p>
    </aside>
  );
}

/** Visible marker for copy that still needs client review before launch. */
export function PendingReviewNote({ children }: { children?: ReactNode }) {
  return (
    <p
      role="note"
      className="rounded-md border-2 border-dashed border-warning bg-warning-surface px-4 py-3 text-sm font-medium text-ink-primary"
    >
      <span className="font-semibold text-warning">Content pending review by Afya Watch Institute.</span>{' '}
      {children ?? 'This section uses placeholder copy and will be replaced with approved text before launch.'}
    </p>
  );
}

/**
 * Decorative band inspired by Kenyan textile geometry. Solid fills only.
 */
export function PatternBand({ className }: { className?: string }) {
  const id = `afy-band-${useId().replace(/:/g, '')}`;
  return (
    <div aria-hidden="true" className={cx('h-4 w-full bg-primary', className)}>
      <svg className="block h-4 w-full" focusable="false">
        <defs>
          <pattern id={id} width="32" height="16" patternUnits="userSpaceOnUse">
            <rect width="32" height="16" fill="#144D36" />
            <path d="M0 16 L8 0 L16 16 Z" fill="#9A4A1E" />
            <path d="M16 16 L24 0 L32 16 Z" fill="#F3EDE3" />
            <rect x="14" y="10" width="4" height="6" fill="#0A2B1E" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
    </div>
  );
}
