'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { bffAuth, homeRouteFor } from '@/lib/api';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    bffAuth
      .me()
      .then((me) => {
        if (active) router.replace(homeRouteFor(me));
      })
      .catch(() => {
        if (active) router.replace('/login');
      });
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="min-h-screen bg-[#F4F5F4] text-[#17211C] flex items-center justify-center p-6">
      <p className="text-sm font-medium text-[#47544D]">Checking your session…</p>
    </main>
  );
}
