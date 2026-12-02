'use client';

import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { ConsoleShell } from '@/components/console-shell';
import { useSession } from '@/lib/session';

/** Every console section needs a signed-in admin; anyone else goes to sign in. */
export default function ConsoleLayout({ children }: { children: ReactNode }) {
  const { admin } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (!admin) router.replace('/signin');
  }, [admin, router]);
  if (!admin) return null;
  return <ConsoleShell>{children}</ConsoleShell>;
}
