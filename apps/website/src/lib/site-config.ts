export function getSiteUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://afyattude.org';
  return configuredUrl.replace(/\/+$/, '');
}

export function getAppUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'https://app.afyattude.org';
  return configuredUrl.replace(/\/+$/, '');
}

export function getApkUrl(): string {
  return process.env.NEXT_PUBLIC_APK_URL?.trim() || '/afyattude.apk';
}
