/** The Rahasya API the console calls, the same value `lib/session.tsx` uses. */
const API_ORIGIN = new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5001').origin;

/**
 * The console's Content-Security-Policy. The recovery page takes the organisation's offline key, which opens every
 * opted-in vault, so only this console's own scripts (each page view gets a fresh nonce) and the scripts they load,
 * such as Google's sign-in, may run. Google's sign-in needs its stylesheet, popup frame and API calls.
 * libsodium compiles WebAssembly, which needs 'wasm-unsafe-eval' (that allows wasm only, never JavaScript eval).
 */
export function contentSecurityPolicy(nonce: string, dev = process.env.NODE_ENV === 'development') {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self' ${API_ORIGIN} https://accounts.google.com/gsi/`,
    'frame-src https://accounts.google.com/gsi/',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}
