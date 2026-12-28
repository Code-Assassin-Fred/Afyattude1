'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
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
    <main className="min-h-screen bg-[#F4F5F4] flex items-center justify-center p-6" role="status" aria-label="Checking session">
      <Loader2 className="h-6 w-6 animate-spin text-[#144D36]" aria-hidden="true" />
    </main>
  );
}
