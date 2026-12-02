import { createRecoveryKeys, fromBase64, ready, sealForRecovery, toBase64, unlockVault } from '@rahasya/crypto';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { FakeGoogleButton } from '@/test/google';
import { fakeSession } from '@/test/session';
import RecoveryPage from './page';

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'r1' }), usePathname: () => '/recovery/r1', useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/lib/session', () => ({ useSession: () => fakeSession }));
vi.mock('@/lib/google', () => ({ GoogleButton: FakeGoogleButton }));

const HOUR = 3_600_000;
const base = {
  id: 'r1',
  user: { id: 'u1', email: 'priya@example.com' },
  requestedBy: { id: 'a2', name: 'Ravi' },
  reason: 'Lost their phone and password',
  createdAt: new Date(Date.now() - HOUR).toISOString(),
  confirmedBy: null,
  confirmedAt: null,
  availableAt: null,
  cancelledAt: null,
  cancelledBy: null,
  usedAt: null,
  waitHours: 48,
};
const request = (extra = {}) => vi.fn(async () => ({ ...base, ...extra }));

beforeAll(() => ready());
beforeEach(() => {
  vi.clearAllMocks();
  fakeSession.api = {
    recovery: request({ status: 'pending' }),
    confirmRecovery: vi.fn(async () => ({})),
    cancelRecovery: vi.fn(async () => ({})),
  };
});

it('shows the request and confirms it with a fresh Google sign-in, which starts the wait', async () => {
  render(<RecoveryPage />);
  expect(await screen.findByText('Lost their phone and password')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm with Google' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Continue with Google' }));
  await waitFor(() => expect(fakeSession.api.confirmRecovery).toHaveBeenCalledWith('r1', 'google-token-continue_with'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('counts down the wait, with Recover off until it ends', async () => {
  fakeSession.api.recovery = request({
    status: 'confirmed',
    confirmedBy: { id: 'a1', name: 'Asha' },
    confirmedAt: base.createdAt,
    availableAt: new Date(Date.now() + 47 * HOUR - 30_000).toISOString(),
  });
  render(<RecoveryPage />);
  expect(await screen.findByText(/^46:59:\d\d left$/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Recover account' }) as HTMLButtonElement).disabled).toBe(true);
});

it('cancels with a reason', async () => {
  render(<RecoveryPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel request' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'User found their password' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel request' }));
  await waitFor(() => expect(fakeSession.api.cancelRecovery).toHaveBeenCalledWith('r1', 'User found their password'));
});

it('recovers in this browser: opens the sealed key with the offline key, and sends only what the new password derives', async () => {
  const org = createRecoveryKeys();
  const vaultKey = crypto.getRandomValues(new Uint8Array(32));
  fakeSession.api.recovery = request({
    status: 'confirmed',
    confirmedBy: { id: 'a1', name: 'Asha' },
    confirmedAt: base.createdAt,
    availableAt: new Date(Date.now() - 1000).toISOString(),
  });
  fakeSession.api.recoveryPackage = vi.fn(async () => ({ requestId: 'r1', user: base.user, sealedKey: toBase64(sealForRecovery(vaultKey, org.publicKey)) }));
  fakeSession.api.completeRecovery = vi.fn(async () => undefined);
  render(<RecoveryPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Recover account' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Organisation recovery key'), { target: { value: toBase64(org.privateKey) } });
  fireEvent.change(within(dialog).getByLabelText('New master password for the user'), { target: { value: 'Brand-New-Master-9' } });
  fireEvent.change(within(dialog).getByLabelText('Confirm new master password'), { target: { value: 'Brand-New-Master-9' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Recover account' }));
  await waitFor(() => expect(fakeSession.api.completeRecovery).toHaveBeenCalled(), { timeout: 20000 });

  const [, sent] = fakeSession.api.completeRecovery.mock.calls[0] as unknown as [string, Record<string, unknown>];
  expect(Object.keys(sent).sort()).toEqual(['authKey', 'kdfParams', 'kdfSalt', 'wrappedVaultKey']);
  expect(JSON.stringify(sent)).not.toContain('Brand-New-Master-9');
  expect(JSON.stringify(sent)).not.toContain(toBase64(vaultKey));
  const opened = unlockVault('Brand-New-Master-9', {
    kdfSalt: fromBase64(sent.kdfSalt as string),
    kdfParams: sent.kdfParams as never,
    wrappedVaultKey: fromBase64(sent.wrappedVaultKey as string),
  });
  expect(opened.vaultKey).toEqual(vaultKey);
  expect(await screen.findByText(/Recovered\./)).toBeTruthy();
}, 30000);

it('refuses a recovery key that isn’t the organisation’s', async () => {
  const org = createRecoveryKeys();
  fakeSession.api.recovery = request({
    status: 'confirmed',
    confirmedBy: { id: 'a1', name: 'Asha' },
    confirmedAt: base.createdAt,
    availableAt: new Date(Date.now() - 1000).toISOString(),
  });
  fakeSession.api.recoveryPackage = vi.fn(async () => ({
    requestId: 'r1',
    user: base.user,
    sealedKey: toBase64(sealForRecovery(new Uint8Array(32), org.publicKey)),
  }));
  fakeSession.api.completeRecovery = vi.fn();
  render(<RecoveryPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Recover account' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Organisation recovery key'), { target: { value: toBase64(createRecoveryKeys().privateKey) } });
  fireEvent.change(within(dialog).getByLabelText('New master password for the user'), { target: { value: 'Brand-New-Master-9' } });
  fireEvent.change(within(dialog).getByLabelText('Confirm new master password'), { target: { value: 'Brand-New-Master-9' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Recover account' }));
  expect((await within(dialog).findByRole('alert')).textContent).toBe('This isn’t the key this vault was sealed to');
  expect(fakeSession.api.completeRecovery).not.toHaveBeenCalled();
});
