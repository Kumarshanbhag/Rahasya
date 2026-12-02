'use client';

import { useEffect, useRef, useState } from 'react';

/** The console's Google OAuth client id, from Google Cloud Console. Baked in at build time. */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';

type Gis = {
  accounts: {
    id: {
      initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; auto_select?: boolean; ux_mode?: 'popup' }) => void;
      renderButton: (el: HTMLElement, o: { theme?: string; size?: string; text?: string; shape?: string; width?: number }) => void;
    };
  };
};
declare global {
  interface Window {
    google?: Gis;
  }
}

let loading: Promise<void> | undefined;
/** Loads Google's sign-in script once. */
function loadGoogle() {
  if (window.google?.accounts) return Promise.resolve();
  return (loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined;
      reject(new Error('Google sign-in couldn’t load. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  }));
}

/**
 * Google's own "Sign in with Google" button. Each press gives a fresh ID token, which the API checks with Google; the
 * console never sees a Google password.
 */
export function GoogleButton({ onToken, text = 'signin_with' }: { onToken: (idToken: string) => void; text?: 'signin_with' | 'continue_with' }) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(onToken);
  latest.current = onToken;
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let gone = false;
    loadGoogle().then(
      () => {
        if (gone || !box.current || !window.google) return;
        window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => latest.current(r.credential), ux_mode: 'popup' });
        window.google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', text, shape: 'pill', width: 300 });
      },
      (e: Error) => setError(e.message),
    );
    return () => {
      gone = true;
    };
  }, [text]);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <p role="alert" className="text-label text-danger">
        Google sign-in isn’t set up: NEXT_PUBLIC_GOOGLE_CLIENT_ID is missing.
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={box} className="min-h-11" />
      {error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
