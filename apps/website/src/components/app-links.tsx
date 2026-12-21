import { Download, LogIn } from 'lucide-react';
import { getAppUrl, getPlayStoreUrl } from '@/lib/site-config';
import { ButtonLink, cx } from './ui';

/**
 * Google Play badge rendered as solid text + mark.
 * TODO(release): swap for the official Google Play badge artwork once the listing is live,
 * following Google's badge guidelines.
 */
export function PlayStoreBadge({ className }: { className?: string }) {
  const playStoreUrl = getPlayStoreUrl();
  if (!playStoreUrl) {
    return (
      <span
        role="status"
        className={cx(
          'inline-flex min-h-12 items-center rounded-md border-2 border-border bg-card px-4 py-2 text-sm font-semibold text-ink-secondary',
          className,
        )}
      >
        Google Play listing pending
      </span>
    );
  }
  return (
    <a
      href={playStoreUrl}
      rel="noopener noreferrer"
      aria-label="Get the Android app on Google Play"
      className={cx(
        'inline-flex min-h-12 items-center gap-3 rounded-md border-2 border-[#000000] bg-[#000000] px-4 py-2 text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        className,
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 24 26" className="h-6 w-6" focusable="false">
        <path d="M1 1 L14 13 L1 25 Z" fill="#00D26A" />
        <path d="M1 1 L18 10 L14 13 Z" fill="#2AA3F5" />
        <path d="M1 25 L18 16 L14 13 Z" fill="#F43B45" />
        <path d="M18 10 L23 13 L18 16 L14 13 Z" fill="#FFC72C" />
      </svg>
      <span className="flex flex-col leading-tight">
        <span className="text-xs font-semibold uppercase tracking-[0.12em]">Get it on</span>
        <span className="text-lg font-semibold">Google Play</span>
      </span>
    </a>
  );
}

export function WebAppLoginButton({ variant = 'primary' as const }: { variant?: 'primary' | 'inverse' }) {
  return (
    <ButtonLink href={getAppUrl()} external variant={variant}>
      <LogIn aria-hidden="true" className="h-5 w-5" />
      Log in to Web App
    </ButtonLink>
  );
}

export function DownloadApkButton({ variant = 'outline' }: { variant?: 'outline' | 'accent' | 'inverse' }) {
  return (
    <ButtonLink href="/download" variant={variant}>
      <Download aria-hidden="true" className="h-5 w-5" />
      Download APK
    </ButtonLink>
  );
}

/** "Get the Android app": Play Store badge plus direct APK route. */
export function AndroidAppLinks({ apkVariant = 'outline' }: { apkVariant?: 'outline' | 'accent' | 'inverse' }) {
  return (
    <div role="group" aria-label="Get the Android app" className="flex flex-wrap items-center gap-3">
      <PlayStoreBadge />
      <DownloadApkButton variant={apkVariant} />
    </div>
  );
}
