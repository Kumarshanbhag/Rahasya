'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Orb } from '@/components/ui';
import { GoogleButton } from '@/lib/google';
import { useSession } from '@/lib/session';

/**
 * Admin sign-in with Google. Only Google accounts an admin invited can get in; an invited admin's first sign-in
 * accepts the invite. The session lasts 15 minutes.
 * TODO(spec): the spec asks for a password and a hardware security key; the owner chose Google sign-in alone.
 */
export default function SignInPage() {
  const { signIn } = useSession();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function withGoogle(idToken: string) {
    setError(undefined);
    setBusy(true);
    try {
      await signIn(idToken);
      router.replace('/users');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="flex w-full max-w-[440px] flex-col items-center gap-6 rounded-card border border-surface-edge bg-surface p-8">
        <Orb />
        <h1 className="font-[family-name:var(--font-heading)] text-page">Rahasya Admin</h1>
        <p className="text-center text-body text-muted">Sign in with the Google account your invite was sent to.</p>
        <GoogleButton onToken={withGoogle} />
        {busy && (
          <p role="status" className="text-label text-muted">
            Signing in…
          </p>
        )}
        {error && (
          <p role="alert" className="w-full text-center text-label text-danger">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
