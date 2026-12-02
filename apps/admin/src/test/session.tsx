import { vi } from 'vitest';

/** A fake session for page tests: a signed-in Owner with every permission, and an API whose calls each test sets. */
export const fakeSession = {
  admin: {
    id: 'a1',
    email: 'owner@example.com',
    name: 'Asha',
    isSuper: false,
    role: 'Owner',
    permissions: ['users.view', 'users.manage', 'recovery', 'audit.view', 'admins.manage'],
  },
  api: {} as Record<string, ReturnType<typeof vi.fn>>,
  signIn: vi.fn(),
  signOut: vi.fn(),
  can: vi.fn(() => true),
};
