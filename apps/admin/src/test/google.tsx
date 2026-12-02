/** Stands in for Google's button in page tests: pressing it hands back a test ID token. */
export function FakeGoogleButton({ onToken, text = 'signin_with' }: { onToken: (idToken: string) => void; text?: string }) {
  return <button onClick={() => onToken(`google-token-${text}`)}>{text === 'continue_with' ? 'Continue with Google' : 'Sign in with Google'}</button>;
}
