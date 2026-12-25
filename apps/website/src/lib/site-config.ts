export function getSiteUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://afyattude.org';
  return configuredUrl.replace(/\/+$/, '');
}
