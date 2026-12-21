/**
 * Public website configuration. Every outbound link and contact detail is read
 * from the environment at call time (so tests and deployments can override it)
 * with a safe production default.
 *
 * NEXT_PUBLIC_* values are inlined by Next.js at build time.
 */

export const DEFAULTS = {
  siteUrl: 'https://afyattude.org',
  appUrl: 'https://app.afyattude.org',
  apkUrl: 'https://downloads.afyattude.org/android/afyattude-latest.apk',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=org.afyattude.app',
  // TODO(client): replace placeholders with confirmed clinic details from Afya Watch Institute.
  clinicName: 'Afya Watch Institute',
  clinicAddress: 'Clinic address to be confirmed, Nairobi, Kenya',
  whatsappNumber: '',
  contactEmail: '',
} as const;

function readEnv(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function getSiteUrl(): string {
  return stripTrailingSlash(readEnv(process.env.NEXT_PUBLIC_SITE_URL, DEFAULTS.siteUrl));
}

export function getAppUrl(): string {
  return stripTrailingSlash(readEnv(process.env.NEXT_PUBLIC_APP_URL, DEFAULTS.appUrl));
}

export function getApkUrl(): string {
  return readEnv(process.env.NEXT_PUBLIC_APK_URL, DEFAULTS.apkUrl);
}

export function getPlayStoreUrl(): string {
  return readEnv(process.env.NEXT_PUBLIC_PLAY_STORE_URL, DEFAULTS.playStoreUrl);
}

/** Returns the published SHA-256 of the current APK, or null when not yet published. */
export function getApkSha256(): string | null {
  const value = process.env.NEXT_PUBLIC_APK_SHA256?.trim().toLowerCase();
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}

export interface ClinicContact {
  name: string;
  address: string;
  /** Digits only, international format without "+", e.g. 2547XXXXXXXX. Empty when unset. */
  whatsappNumber: string;
  email: string;
}

export function getClinicContact(): ClinicContact {
  return {
    name: readEnv(process.env.NEXT_PUBLIC_CLINIC_NAME, DEFAULTS.clinicName),
    address: readEnv(process.env.NEXT_PUBLIC_CLINIC_ADDRESS, DEFAULTS.clinicAddress),
    whatsappNumber: readEnv(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER, DEFAULTS.whatsappNumber).replace(/\D/g, ''),
    email: readEnv(process.env.NEXT_PUBLIC_CONTACT_EMAIL, DEFAULTS.contactEmail),
  };
}

export function whatsappLink(number: string): string | null {
  return number ? `https://wa.me/${number}` : null;
}

export const NAV_ITEMS = [
  { href: '/method', label: 'Our method' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/founder', label: 'Founder' },
  { href: '/stories', label: 'Stories' },
  { href: '/contact', label: 'Contact' },
] as const;
