'use client';

import { usePathname } from 'next/navigation';
import { SiteFooter } from './site-chrome';

export function ConditionalSiteFooter() {
  const pathname = usePathname();

  return pathname === '/' ? null : <SiteFooter />;
}
