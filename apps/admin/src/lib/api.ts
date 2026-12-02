export type AdminProfile = { id: string; email: string; name: string; isSuper: boolean; role: string; permissions?: string[] };
export type Session = { accessToken: string; expiresIn: number; admin: AdminProfile };

export type UserRow = {
  id: string;
  email: string;
  status: 'active' | 'locked' | 'suspended' | 'invited';
  twoFactor: boolean | null;
  emergencyAccess: 'recovery_pending' | 'opted_in' | 'not_set_up';
  lastActiveAt: string | null;
  vaultItems: number;
};
export type UsersSummary = { users: number; invitedThisMonth: number; activeToday: number; twoStep: { on: number; missing: number }; recoveryRequests: number };
export type UserFilter = 'all' | 'locked' | 'invited' | 'no2fa';

export type AuditEntry = {
  id: string;
  at: string;
  actor: { type: string; id: string | null; label: string };
  action: string;
  category: 'signin' | 'admin' | 'emergency' | string;
  target: { id: string | null; label: string };
  reason: string | null;
  device: string | null;
  ip: string | null;
  result: 'success' | 'failed' | 'blocked' | string;
};
export type AuditCategory = 'signin' | 'admin' | 'emergency';
export type AuditQuery = { category?: AuditCategory; search?: string; before?: string };

export type AdminRow = {
  id: string;
  email: string;
  name: string;
  role: { id: string; name: string };
  isSuper: boolean;
  status: 'active' | 'invited' | 'suspended' | 'frozen';
  lastLoginAt: string | null;
  you: boolean;
};
export type Role = { id: string; name: string; permissions: string[]; builtIn: boolean; admins: number };

/** pending: waiting for an admin's key; confirmed: in the wait, or ready once availableAt passes; used: recovered. */
export type RecoveryStatus = 'pending' | 'confirmed' | 'cancelled' | 'used';
export type RecoveryRequest = {
  id: string;
  user: { id: string; email: string };
  requestedBy: { id: string; name: string };
  reason: string;
  status: RecoveryStatus;
  createdAt: string;
  confirmedBy: { id: string; name: string } | null;
  confirmedAt: string | null;
  availableAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  usedAt: string | null;
};

/** A failed call. status 0 means the server couldn't be reached. */
export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Options = {
  baseUrl: string;
  fetch?: typeof fetch;
  /** The current session's token, if signed in. */
  token: () => string | undefined;
  /** The session ended (expired or revoked): back to sign in. */
  onExpired: () => void;
};

const query = (params: Record<string, string | undefined>) => {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1]));
  return q.size ? `?${q}` : '';
};

/** The admin console's calls to the Rahasya API. Every action on an account carries a reason for the audit log. */
export function createAdminApi({ baseUrl, fetch: doFetch = fetch, token, onExpired }: Options) {
  async function call<T>(method: string, path: string, body?: unknown, as: 'json' | 'text' = 'json'): Promise<T> {
    const headers: Record<string, string> = {};
    const t = token();
    if (t) headers.authorization = `Bearer ${t}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new AdminApiError(0, 'Can’t reach the Rahasya server. Check your connection.');
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { message?: string | string[] };
      const message = Array.isArray(data.message) ? data.message.join('. ') : (data.message ?? 'Something went wrong');
      if (res.status === 401 && t) onExpired();
      throw new AdminApiError(res.status, message);
    }
    if (res.status === 204) return undefined as T;
    return (as === 'text' ? res.text() : res.json()) as Promise<T>;
  }

  return {
    /** Sign in with a Google ID token; an invited admin's first sign-in accepts the invite. */
    googleSignIn: (idToken: string) => call<Session>('POST', '/admin/auth/google', { idToken }),
    me: () => call<AdminProfile & { permissions: string[] }>('GET', '/admin/auth/me'),

    users: (q: { filter?: UserFilter; search?: string }) => call<{ summary: UsersSummary; users: UserRow[] }>('GET', `/admin/users${query(q)}`),
    lockUser: (id: string, reason: string) => call<void>('POST', `/admin/users/${id}/lock`, { reason }),
    suspendUser: (id: string, reason: string) => call<void>('POST', `/admin/users/${id}/suspend`, { reason }),
    activateUser: (id: string, reason: string) => call<void>('POST', `/admin/users/${id}/activate`, { reason }),
    resetTwoFactor: (id: string, reason: string) => call<void>('POST', `/admin/users/${id}/reset-2fa`, { reason }),
    inviteUser: (email: string) => call<{ id: string; email: string }>('POST', '/admin/invites', { email }),

    audit: (q: AuditQuery) => call<{ entries: AuditEntry[]; nextBefore: string | null }>('GET', `/admin/audit${query(q)}`),
    verifyAudit: () => call<{ verified: boolean; checked: number; brokenAt?: string }>('GET', '/admin/audit/verify'),
    exportAudit: (q: AuditQuery) => call<string>('GET', `/admin/audit/export${query(q)}`, undefined, 'text'),

    admins: () => call<AdminRow[]>('GET', '/admin/admins'),
    inviteAdmin: (body: { email: string; name: string; roleId: string }) => call<{ id: string; signInUrl: string }>('POST', '/admin/admins', body),
    updateAdmin: (id: string, body: { roleId?: string; status?: 'ACTIVE' | 'SUSPENDED'; reason: string }) => call<void>('PATCH', `/admin/admins/${id}`, body),
    removeAdmin: (id: string, reason: string) => call<void>('DELETE', `/admin/admins/${id}`, { reason }),
    /** Hands the super admin role to another admin, confirmed with the super admin's fresh Google sign-in. */
    handover: (adminId: string, idToken: string) => call<void>('POST', '/admin/super/handover', { adminId, idToken }),
    roles: () => call<Role[]>('GET', '/admin/roles'),

    recoveries: (status: 'open' | 'all' = 'open') => call<RecoveryRequest[]>('GET', `/admin/recovery${query({ status })}`),
    recovery: (id: string) => call<RecoveryRequest & { waitHours: number }>('GET', `/admin/recovery/${id}`),
    startRecovery: (userId: string, reason: string) => call<{ id: string }>('POST', '/admin/recovery', { userId, reason }),
    /** Confirming takes a fresh Google sign-in by this admin; it starts the waiting period. */
    confirmRecovery: (id: string, idToken: string) => call<RecoveryRequest>('POST', `/admin/recovery/${id}/confirm`, { idToken }),
    cancelRecovery: (id: string, reason: string) => call<RecoveryRequest>('POST', `/admin/recovery/${id}/cancel`, { reason }),
    /** After the wait: the vault key, still sealed to the organisation's offline key. */
    recoveryPackage: (id: string) =>
      call<{ requestId: string; user: { id: string; email: string }; sealedKey: string }>('GET', `/admin/recovery/${id}/package`),
    /** Only what a new master password derives, made in this browser; never the password or the vault key. */
    completeRecovery: (
      id: string,
      body: { authKey: string; kdfSalt: string; kdfParams: { memoryKiB: number; iterations: number; parallelism: number }; wrappedVaultKey: string },
    ) => call<void>('POST', `/admin/recovery/${id}/complete`, body),
  };
}

export type AdminApi = ReturnType<typeof createAdminApi>;
