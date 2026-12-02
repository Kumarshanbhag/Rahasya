'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { PageTop } from '@/components/console-shell';
import { Button, Chip, Dialog, Field, Menu, ReasonDialog, SearchBox, Tile, when } from '@/components/ui';
import type { UserFilter, UserRow, UsersSummary } from '@/lib/api';
import { useSession } from '@/lib/session';

const FILTERS: { value: UserFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'locked', label: 'Locked' },
  { value: 'invited', label: 'Invited' },
  { value: 'no2fa', label: 'No 2FA' },
];
const STATUS_TONE = { active: 'success', locked: 'danger', suspended: 'warning', invited: 'accent' } as const;
const ACCESS_TEXT = { opted_in: 'Opted in', not_set_up: 'Not set up', recovery_pending: 'Recovery pending' };

type Action = { user: UserRow; kind: 'lock' | 'suspend' | 'activate' | 'reset-2fa' | 'recover' };
const ACTION_TEXT: Record<Action['kind'], string> = {
  lock: 'Lock account',
  suspend: 'Suspend account',
  activate: 'Re-enable account',
  'reset-2fa': 'Reset two-step sign-in',
  recover: 'Start recovery',
};

/**
 * Everyone with a vault: counts across the top, filters, and each account with its status, two-step sign-in,
 * emergency access and activity. Admins with the right role lock, suspend, re-enable or reset two-step sign-in
 * from a row's menu, always giving a reason. Admins never see what's inside a vault, only how many entries it has.
 */
export default function UsersPage() {
  const { api, can } = useSession();
  const router = useRouter();
  const [filter, setFilter] = useState<UserFilter>('all');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<{ summary: UsersSummary; users: UserRow[] }>();
  const [error, setError] = useState<string>();
  const [action, setAction] = useState<Action>();
  const [inviting, setInviting] = useState(false);
  const [notice, setNotice] = useState<string>();

  const load = useCallback(() => {
    api.users({ filter, search: search.trim() || undefined }).then(setData, (e: Error) => setError(e.message));
  }, [api, filter, search]);
  useEffect(load, [load]);

  async function act({ user, kind }: Action, reason: string) {
    if (kind === 'recover') return router.push(`/recovery/${(await api.startRecovery(user.id, reason)).id}`);
    const run = { lock: api.lockUser, suspend: api.suspendUser, activate: api.activateUser, 'reset-2fa': api.resetTwoFactor }[kind];
    await run(user.id, reason);
    setNotice(`${ACTION_TEXT[kind]}: done for ${user.email}`);
    load();
  }

  const menu = (user: UserRow) => {
    if (user.status === 'invited') return null;
    const items: { label: string; onSelect: () => void; danger?: boolean }[] = !can('users.manage')
      ? []
      : user.status === 'active'
        ? [
            { label: 'Lock', onSelect: () => setAction({ user, kind: 'lock' }) },
            { label: 'Suspend', onSelect: () => setAction({ user, kind: 'suspend' }), danger: true },
          ]
        : [{ label: 'Re-enable', onSelect: () => setAction({ user, kind: 'activate' }) }];
    if (can('users.manage') && user.twoFactor) items.push({ label: 'Reset two-step sign-in', onSelect: () => setAction({ user, kind: 'reset-2fa' }) });
    // Only users who turned recovery on can be recovered, and only one request at a time.
    if (can('recovery') && user.emergencyAccess === 'opted_in') items.push({ label: 'Start recovery', onSelect: () => setAction({ user, kind: 'recover' }) });
    if (!items.length) return null;
    return <Menu label={`Actions for ${user.email}`} items={items} />;
  };

  const s = data?.summary;
  const coverage = s && s.users ? Math.round((s.twoStep.on / s.users) * 100) : 0;
  const status = (u: UserRow) => <Chip tone={STATUS_TONE[u.status]}>{u.status[0]!.toUpperCase() + u.status.slice(1)}</Chip>;
  const access = (u: UserRow) => (
    <Chip tone={u.emergencyAccess === 'recovery_pending' ? 'warning' : u.emergencyAccess === 'opted_in' ? 'success' : 'muted'}>
      {ACCESS_TEXT[u.emergencyAccess]}
    </Chip>
  );
  const twoStep = (u: UserRow) => (u.twoFactor === null ? '—' : u.twoFactor ? 'On' : 'Off');

  return (
    <>
      <PageTop
        title="Users"
        subtitle={s ? `${s.users} ${s.users === 1 ? 'person' : 'people'}` : undefined}
        search={<SearchBox label="Search by email" value={search} onChange={setSearch} />}
        action={can('users.manage') && <Button onClick={() => setInviting(true)}>Invite user</Button>}
      />
      <main className="flex flex-col gap-4 p-5 md:p-6">
        {error && (
          <p role="alert" className="text-label text-danger">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-label text-success">
            {notice}
          </p>
        )}
        {s && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Tile label="Users" value={s.users} detail={`${s.invitedThisMonth} invited this month`} />
            <Tile label="Active today" value={s.activeToday} />
            <Tile label="Two-step coverage" value={coverage} suffix="%" detail={`${s.twoStep.missing} without it`} />
            <Tile label="Recovery requests" value={s.recoveryRequests} />
          </div>
        )}

        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={`min-h-10 rounded-full px-4 text-label ${filter === f.value ? 'bg-accent text-on-accent' : 'border border-surface-edge bg-surface'}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {data && data.users.length === 0 && <p className="py-10 text-center text-body text-muted">No one matches.</p>}

        {/* Wide screens: a table. A pending recovery tints the row amber. */}
        {data && data.users.length > 0 && (
          <table className="hidden w-full border-collapse text-left text-label md:table">
            <thead className="text-caption text-muted">
              <tr>
                {['User', 'Status', '2FA', 'Emergency access', 'Last active', 'Vault items', ''].map((h) => (
                  <th key={h} scope="col" className="border-b border-surface-edge px-3 py-2 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} className={`border-b border-surface-edge ${u.emergencyAccess === 'recovery_pending' ? 'bg-warning/10' : ''}`}>
                  <td className="px-3 py-3">{u.email}</td>
                  <td className="px-3 py-3">{status(u)}</td>
                  <td className="px-3 py-3">{twoStep(u)}</td>
                  <td className="px-3 py-3">{access(u)}</td>
                  <td className="px-3 py-3 text-muted">{when(u.lastActiveAt)}</td>
                  <td className="px-3 py-3">{u.vaultItems}</td>
                  <td className="px-3 py-3 text-right">{menu(u)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Phones: one card with a row per person. */}
        {data && data.users.length > 0 && (
          <ul className="divide-y divide-surface-edge rounded-card border border-surface-edge bg-surface md:hidden">
            {data.users.map((u) => (
              <li key={u.id} className={`flex items-center gap-3 p-4 ${u.emergencyAccess === 'recovery_pending' ? 'bg-warning/10' : ''}`}>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-body">{u.email}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {status(u)} {access(u)} <Chip>2FA {twoStep(u)}</Chip>
                  </span>
                </div>
                {menu(u)}
              </li>
            ))}
          </ul>
        )}
      </main>

      {action && (
        <ReasonDialog
          title={`${ACTION_TEXT[action.kind]} for ${action.user.email}?`}
          action={ACTION_TEXT[action.kind]}
          tone={action.kind === 'suspend' ? 'danger' : action.kind === 'recover' ? 'privileged' : 'primary'}
          onConfirm={(reason) => act(action, reason)}
          onClose={() => setAction(undefined)}
        />
      )}
      {inviting && (
        <InviteDialog
          onClose={() => setInviting(false)}
          onInvite={async (email) => {
            await api.inviteUser(email);
            setNotice(`Invited ${email}`);
            load();
          }}
        />
      )}
    </>
  );
}

function InviteDialog({ onInvite, onClose }: { onInvite: (email: string) => Promise<void>; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      await onInvite(email.trim());
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog title="Invite a user" onClose={onClose}>
      <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
      {error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
      <Button busy={busy} onClick={send}>
        Send invite
      </Button>
      <Button tone="secondary" onClick={onClose}>
        Cancel
      </Button>
    </Dialog>
  );
}
