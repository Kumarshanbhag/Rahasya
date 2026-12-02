import { createRecoveryKeys, fromBase64, openRecoveryKey, ready, recoveryKeyFingerprint, toBase64 } from '@rahasya/crypto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { EmergencyRecovery } from '../emergency-recovery';

const mockApi = {
  recoveryStatus: jest.fn(),
  recoveryPublicKey: jest.fn(),
  optInRecovery: jest.fn(),
  optOutRecovery: jest.fn(),
  myRecoveries: jest.fn(),
  cancelMyRecovery: jest.fn(),
};
const mockVaultKey = new Uint8Array(32).fill(9);
// One function for every render, as the real session store gives.
const mockAuthorized = (call: (token: string) => Promise<unknown>) => call('jwt');
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select({ vaultKey: mockVaultKey, authorized: mockAuthorized }),
}));
jest.mock('@/lib/api', () => ({
  get api() {
    return mockApi;
  },
}));

let org: { publicKey: Uint8Array; privateKey: Uint8Array };
beforeAll(async () => {
  await ready();
  org = createRecoveryKeys();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.recoveryStatus.mockResolvedValue({ optedIn: false });
  mockApi.recoveryPublicKey.mockResolvedValue({ publicKey: toBase64(org.publicKey) });
  mockApi.optInRecovery.mockResolvedValue(undefined);
  mockApi.optOutRecovery.mockResolvedValue(undefined);
  mockApi.myRecoveries.mockResolvedValue([]);
  mockApi.cancelMyRecovery.mockResolvedValue(undefined);
});

it('turns recovery on with a copy of the vault key only the organisation’s offline key can open', async () => {
  // Off when the page opens and while the check code is showing; on once the sealed copy is stored.
  mockApi.recoveryStatus.mockResolvedValueOnce({ optedIn: false }).mockResolvedValueOnce({ optedIn: false }).mockResolvedValue({ optedIn: true });
  await render(<EmergencyRecovery />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Turn on emergency recovery' }));
  // Nothing is sealed until the user has seen the organisation key's check code and said it matches.
  expect(await screen.findByText(recoveryKeyFingerprint(org.publicKey))).toBeOnTheScreen();
  expect(mockApi.optInRecovery).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'The code matches, turn on' }));
  await waitFor(() => expect(mockApi.optInRecovery).toHaveBeenCalled());
  const sealed = fromBase64(mockApi.optInRecovery.mock.calls[0]![1]);
  expect(openRecoveryKey(sealed, org.privateKey)).toEqual(mockVaultKey);
  expect(await screen.findByText('On')).toBeOnTheScreen();
});

it('seals nothing when the user says the code doesn’t match', async () => {
  await render(<EmergencyRecovery />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Turn on emergency recovery' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Cancel' }));
  expect(mockApi.optInRecovery).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Turn on emergency recovery' })).toBeOnTheScreen();
});

it('says so when the organisation hasn’t set recovery up', async () => {
  mockApi.recoveryPublicKey.mockRejectedValue(Object.assign(new Error('Your organisation has not set up recovery'), { status: 404 }));
  await render(<EmergencyRecovery />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Turn on emergency recovery' }));
  expect(await screen.findByText('Your organisation has not set up recovery')).toBeOnTheScreen();
  expect(mockApi.optInRecovery).not.toHaveBeenCalled();
});

it('turns it off', async () => {
  mockApi.recoveryStatus.mockResolvedValueOnce({ optedIn: true }).mockResolvedValue({ optedIn: false });
  await render(<EmergencyRecovery />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Turn off emergency recovery' }));
  await waitFor(() => expect(mockApi.optOutRecovery).toHaveBeenCalledWith('jwt'));
  expect(await screen.findByText('Off')).toBeOnTheScreen();
});

it('warns about an open request from an admin, which the user can cancel', async () => {
  mockApi.recoveryStatus.mockResolvedValue({ optedIn: true });
  mockApi.myRecoveries.mockResolvedValue([
    { id: 'r1', status: 'confirmed', reason: 'Lost their phone', createdAt: '2026-10-12T10:00:00Z', availableAt: '2026-10-14T10:00:00Z' },
    { id: 'r0', status: 'cancelled', reason: 'Old', createdAt: '2026-09-01T10:00:00Z', availableAt: null },
  ]);
  await render(<EmergencyRecovery />);
  expect(await screen.findByText(/An admin asked to recover your account: Lost their phone/)).toBeOnTheScreen();
  expect(screen.queryByText(/Old/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel this recovery' }));
  await waitFor(() => expect(mockApi.cancelMyRecovery).toHaveBeenCalledWith('jwt', 'r1'));
});
