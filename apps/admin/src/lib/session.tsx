'use client';

import type { AdminPermission } from '@rahasya/config';
import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { type AdminApi, type AdminProfile, createAdminApi } from './api';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5001';

type Signed = { token: string; admin: AdminProfile & { permissions: string[] }; expiresAt: number };
type Value = {
  admin?: Signed['admin'];
  api: AdminApi;
  /** With an ID token from Sign in with Google. */
  signIn: (idToken: string) => Promise<void>;
  signOut: () => void;
  can: (permission: AdminPermission) => boolean;
};

const SessionContext = createContext<Value | null>(null);

/**
 * The signed-in admin. The session token is kept in memory only, never in browser storage: reloading the page or
 * closing the tab signs out, and the session ends by itself after 15 minutes.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Signed>();
  const current = useRef(session);
  current.current = session;

  const signOut = useCallback(() => {
    setSession(undefined);
    router.replace('/signin');
  }, [router]);

  const api = useMemo(() => createAdminApi({ baseUrl: API_URL, token: () => current.current?.token, onExpired: signOut }), [signOut]);

  useEffect(() => {
    if (!session) return;
    const end = setTimeout(signOut, session.expiresAt - Date.now());
    return () => clearTimeout(end);
  }, [session, signOut]);

  const signIn = useCallback(
    async (idToken: string) => {
      const signed = await api.googleSignIn(idToken);
      const expiresAt = Date.now() + signed.expiresIn * 1000;
      current.current = { token: signed.accessToken, admin: { ...signed.admin, permissions: [] }, expiresAt };
      const me = await api.me();
      setSession({ token: signed.accessToken, admin: me, expiresAt });
    },
    [api],
  );

  const value = useMemo<Value>(
    () => ({ admin: session?.admin, api, signIn, signOut, can: (p) => !!session && (session.admin.isSuper || session.admin.permissions.includes(p)) }),
    [session, api, signIn, signOut],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession needs a SessionProvider');
  return value;
}
