import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fakeSession } from '@/test/session';
import UsersPage from './page';

const push = vi.fn();
vi.mock('next/navigation', () => ({ usePathname: () => '/users', useRouter: () => ({ push }) }));
vi.mock('@/lib/session', () => ({ useSession: () => fakeSession }));

const summary = { users: 4, invitedThisMonth: 1, activeToday: 2, twoStep: { on: 3, missing: 1 }, recoveryRequests: 1 };
const user = (id: string, email: string, extra = {}) => ({
  id,
  email,
  status: 'active',
  twoFactor: true,
  emergencyAccess: 'opted_in',
  lastActiveAt: null,
  vaultItems: 12,
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  fakeSession.api = {
    users: vi.fn(async () => ({ summary, users: [user('u1', 'priya@example.com'), user('u2', 'ravi@example.com', { emergencyAccess: 'recovery_pending' })] })),
    lockUser: vi.fn(async () => undefined),
    inviteUser: vi.fn(async () => ({ id: 'i1', email: 'new@example.com' })),
  };
});

it('shows the counts and every account with its state', async () => {
  render(<UsersPage />);
  expect(await screen.findByLabelText('Two-step coverage: 75%')).toBeTruthy();
  expect(screen.getByLabelText('Recovery requests: 1')).toBeTruthy();
  const rows = within(screen.getByRole('table')).getAllByRole('row');
  expect(rows).toHaveLength(3);
  expect(within(rows[2]!).getByText('Recovery pending')).toBeTruthy();
});

it('filters, and searches by email', async () => {
  render(<UsersPage />);
  await screen.findByRole('table');
  fireEvent.click(screen.getByRole('button', { name: 'No 2FA' }));
  await waitFor(() => expect(fakeSession.api.users).toHaveBeenLastCalledWith({ filter: 'no2fa', search: undefined }));
  fireEvent.change(screen.getByLabelText('Search by email'), { target: { value: 'ravi' } });
  await waitFor(() => expect(fakeSession.api.users).toHaveBeenLastCalledWith({ filter: 'no2fa', search: 'ravi' }));
});

it('locks an account from its menu, asking why first', async () => {
  render(<UsersPage />);
  fireEvent.click(within(await screen.findByRole('table')).getByRole('button', { name: 'Actions for priya@example.com' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Lock' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lock account' }));
  expect(within(dialog).getByRole('alert').textContent).toMatch(/Say why/);
  fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Lost laptop' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lock account' }));
  await waitFor(() => expect(fakeSession.api.lockUser).toHaveBeenCalledWith('u1', 'Lost laptop'));
  expect(await screen.findByRole('status')).toHaveProperty('textContent', 'Lock account: done for priya@example.com');
});

it('hides account actions from admins whose role can only view', async () => {
  fakeSession.can.mockImplementation(((p: string) => p === 'users.view') as never);
  render(<UsersPage />);
  await screen.findByRole('table');
  expect(screen.queryByRole('button', { name: /^Actions for/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Invite user' })).toBeNull();
  fakeSession.can.mockImplementation(() => true);
});

it('starts a recovery for someone who turned it on, with a reason, and opens it', async () => {
  fakeSession.api.startRecovery = vi.fn(async () => ({ id: 'r9' }));
  render(<UsersPage />);
  fireEvent.click(within(await screen.findByRole('table')).getByRole('button', { name: 'Actions for priya@example.com' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Start recovery' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Lost their master password, identity checked' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Start recovery' }));
  await waitFor(() => expect(push).toHaveBeenCalledWith('/recovery/r9'));
  expect(fakeSession.api.startRecovery).toHaveBeenCalledWith('u1', 'Lost their master password, identity checked');
});

it('offers no recovery for someone with one already open', async () => {
  render(<UsersPage />);
  fireEvent.click(within(await screen.findByRole('table')).getByRole('button', { name: 'Actions for ravi@example.com' }));
  expect(screen.queryByRole('menuitem', { name: 'Start recovery' })).toBeNull();
});
