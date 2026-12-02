import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { FakeGoogleButton } from '@/test/google';
import { fakeSession } from '@/test/session';
import SignInPage from './page';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/session', () => ({ useSession: () => fakeSession }));
vi.mock('@/lib/google', () => ({ GoogleButton: FakeGoogleButton }));

beforeEach(() => vi.clearAllMocks());

it('signs in with Google, then opens Users', async () => {
  fakeSession.signIn.mockResolvedValue(undefined);
  render(<SignInPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/users'));
  expect(fakeSession.signIn).toHaveBeenCalledWith('google-token-signin_with');
});

it('says why a Google account can’t get in', async () => {
  fakeSession.signIn.mockRejectedValue(new Error('This Google account isn’t an admin of this console'));
  render(<SignInPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect((await screen.findByRole('alert')).textContent).toBe('This Google account isn’t an admin of this console');
  expect(replace).not.toHaveBeenCalled();
});
