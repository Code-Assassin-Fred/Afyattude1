'use client';

/**
 * Afyattude shared web UI kit.
 *
 * Every surface here is a solid, opaque token from @afyattude/ui-tokens (via the Tailwind preset).
 * Never introduce `/<opacity>` background utilities, `bg-opacity-*`, `backdrop-blur-*` or
 * translucent rgba/hsla backgrounds — `pnpm ui:opacity-audit` fails CI if you do.
 */

import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from 'lucide-react';

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ------------------------------------------------------------------ Button */

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'accent' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground border border-primary hover:bg-primary-hover active:bg-primary-active',
  secondary: 'bg-card text-ink-primary border border-border-strong hover:bg-surface-subtle',
  danger: 'bg-danger text-danger-foreground border border-danger hover:bg-[#8E1E18]',
  accent: 'bg-accent text-accent-foreground border border-accent hover:bg-accent-hover',
  ghost: 'bg-surface text-ink-secondary border border-surface hover:bg-surface-subtle hover:text-ink-primary',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Registered backend action id, e.g. `meal_log.confirm_planned`. Required for parity audit on mutations. */
  actionId?: string;
  icon?: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  actionId,
  icon,
  className,
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      data-action={actionId}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center rounded-md font-semibold transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------- Card */

export interface CardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  as?: 'section' | 'div' | 'article';
  padded?: boolean;
}

export function Card({
  title,
  description,
  actions,
  as: Tag = 'section',
  padded = true,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag className={cx('rounded-lg bg-card border border-border', className)} {...rest}>
      {title || actions ? (
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            {title ? <h2 className="text-base font-semibold text-ink-primary">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-sm text-ink-secondary">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={padded ? 'p-5' : undefined}>{children}</div>
    </Tag>
  );
}

/* ------------------------------------------------------------------- Badge */

const BADGE_TONES: Record<Tone, string> = {
  neutral: 'bg-muted-surface text-ink-secondary border-muted-border',
  primary: 'bg-primary-soft text-[#0E3928] border-success-border',
  success: 'bg-success-surface text-success border-success-border',
  warning: 'bg-warning-surface text-warning border-warning-border',
  danger: 'bg-danger-surface text-danger border-danger-border',
  info: 'bg-info-surface text-info border-info-border',
  accent: 'bg-accent-soft text-accent border-[#E8C4AE]',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Maps a scorecard risk band to a badge tone. */
export function riskTone(band: string | null | undefined): Tone {
  if (band === 'low') return 'success';
  if (band === 'moderate') return 'warning';
  if (band === 'highest') return 'danger';
  return 'neutral';
}

/* ------------------------------------------------------------------- Alert */

const ALERT_ICON: Record<'info' | 'success' | 'warning' | 'danger', React.ReactNode> = {
  info: <Info className="h-5 w-5 shrink-0" aria-hidden />,
  success: <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />,
  warning: <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />,
  danger: <XCircle className="h-5 w-5 shrink-0" aria-hidden />,
};

const ALERT_TONES = {
  info: 'bg-info-surface text-[#103A61] border-info-border',
  success: 'bg-success-surface text-[#0F4A2A] border-success-border',
  warning: 'bg-warning-surface text-[#6E3604] border-warning-border',
  danger: 'bg-danger-surface text-[#7A1A14] border-danger-border',
} as const;

export function Alert({
  tone = 'info',
  title,
  children,
  className,
  role,
}: {
  tone?: keyof typeof ALERT_TONES;
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  role?: 'alert' | 'status';
}) {
  return (
    <div
      role={role ?? (tone === 'danger' ? 'alert' : 'status')}
      className={cx('flex gap-3 rounded-md border px-4 py-3 text-sm', ALERT_TONES[tone], className)}
    >
      {ALERT_ICON[tone]}
      <div className="min-w-0 space-y-0.5">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="leading-relaxed">{children}</div> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Form fields */

const CONTROL =
  'block w-full rounded-md border border-border-strong bg-card px-3 text-sm text-ink-primary placeholder:text-ink-muted ' +
  'focus:border-primary focus:outline focus:outline-2 focus:outline-offset-0 focus:outline-primary ' +
  'disabled:bg-surface-subtle disabled:text-ink-muted';

interface FieldShellProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}

export function Field({ label, htmlFor, hint, error, children }: FieldShellProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink-primary">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const TextInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...rest }, ref) {
    return <input ref={ref} className={cx(CONTROL, 'h-10', className)} {...rest} />;
  },
);

export const TextArea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextArea({ className, rows = 3, ...rest }, ref) {
    return <textarea ref={ref} rows={rows} className={cx(CONTROL, 'py-2', className)} {...rest} />;
  },
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) {
    return (
      <select ref={ref} className={cx(CONTROL, 'h-10 pr-8', className)} {...rest}>
        {children}
      </select>
    );
  },
);

/* --------------------------------------------------------------- StatTile */

export function StatTile({
  label,
  value,
  unit,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  hint?: React.ReactNode;
  tone?: Tone;
}) {
  const accent: Record<Tone, string> = {
    neutral: 'border-l-border-strong',
    primary: 'border-l-primary',
    success: 'border-l-success',
    warning: 'border-l-warning',
    danger: 'border-l-danger',
    info: 'border-l-info',
    accent: 'border-l-accent',
  };
  return (
    <div className={cx('rounded-lg border border-border border-l-4 bg-card px-4 py-3', accent[tone])}>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 flex items-baseline gap-1 text-2xl font-semibold tabular-nums text-ink-primary">
        {value}
        {unit ? <span className="text-sm font-medium text-ink-secondary">{unit}</span> : null}
      </p>
      {hint ? <p className="mt-0.5 text-xs text-ink-secondary">{hint}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------- Loading / Empty */

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-6 text-sm text-ink-secondary">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      <span>{label}…</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border-strong bg-surface px-6 py-10 text-center">
      <p className="text-sm font-semibold text-ink-primary">{title}</p>
      {description ? <p className="mx-auto mt-1 max-w-md text-sm text-ink-secondary">{description}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

/* --------------------------------------------------------------- Tabs */

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: ReadonlyArray<{ id: T; label: string; badge?: string | number }>;
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 border-b border-border">
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cx(
              '-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium',
              'focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary',
              active
                ? 'border-primary bg-card text-primary'
                : 'border-surface bg-surface text-ink-secondary hover:text-ink-primary',
            )}
          >
            {t.label}
            {t.badge !== undefined && t.badge !== 0 ? (
              <span className="rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-semibold leading-none text-accent-foreground">
                {t.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------- Table */

export function DataTable({
  columns,
  children,
  caption,
}: {
  columns: ReadonlyArray<{ key: string; label: string; align?: 'left' | 'right' }>;
  children: React.ReactNode;
  caption?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="min-w-full divide-y divide-border text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="bg-surface-subtle">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cx(
                  'px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-secondary',
                  c.align === 'right' ? 'text-right' : 'text-left',
                )}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">{children}</tbody>
      </table>
    </div>
  );
}

export { cx };
