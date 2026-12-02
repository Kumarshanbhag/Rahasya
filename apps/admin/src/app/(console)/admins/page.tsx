'use client';

import { useCallback, useEffect, useState } from 'react';
import { PageTop } from '@/components/console-shell';
import { Button, Chip, Dialog, Field, Menu, ReasonDialog, when } from '@/components/ui';
import type { AdminRow, Role } from '@/lib/api';
import { GoogleButton } from '@/lib/google';
import { useSession } from '@/lib/session';

type Pending = { kind: 'role' | 'suspend' | 'activate' | 'remove' | 'handover'; admin: AdminRow };

/**
 * The people who can use this console, and the roles that decide what each can do. Only the super admin and
 * Owners reach this page. Invited admins show "Invite pending" until their first Google sign-in. The super admin
 * can't be changed by anyone; they alone can hand the role on, confirmed with a fresh Google sign-in of their own.
 * TODO(spec): custom roles can be created through the API, but no screen for building one is specified.
 */
export default function AdminsPage() {
  const { api, admin: me } = useSession();
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<Pending>();
  const [notice, setNotice] = useState<string>();

  const load = useCallback(() => {
    Promise.all([api.admins(), api.roles()]).then(
      ([a, r]) => {
        setAdmins(a);
        setRoles(r);
      },
      (e: Error) => setError(e.message),
    );
  }, [api]);
  useEffect(load, [load]);

  const menu = (a: AdminRow) => {
    if (a.isSuper)
      return (
        <span aria-label="Protected: the super admin can’t be changed" title="Protected" className="px-3 text-muted">
          🔒
        </span>
      );
    if (a.you) return null;
    const items = [
      { label: 'Change role', onSelect: () => setPending({ kind: 'role', admin: a }) },
      a.status === 'active'
        ? { label: 'Suspend', onSelect: () => setPending({ kind: 'suspend', admin: a }), danger: true }
        : { label: 'Re-enable', onSelect: () => setPending({ kind: 'activate', admin: a }) },
      { label: 'Remove', onSelect: () => setPending({ kind: 'remove', admin: a }), danger: true },
    ];
    if (me?.isSuper && a.status === 'active') items.push({ label: 'Hand over super admin', onSelect: () => setPending({ kind: 'handover', admin: a }) });
    return <Menu label={`Actions for ${a.name}`} items={items} />;
  };

  const done = (text: string) => {
    setNotice(text);
    setPending(undefined);
    load();
  };

  return (
    <>
      <PageTop
        title="Admins and roles"
        subtitle={`${admins.length} ${admins.length === 1 ? 'admin' : 'admins'}`}
        action={<Button onClick={() => setAdding(true)}>Add admin</Button>}
      />
      <main className="flex flex-col gap-6 p-5 md:p-6">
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

        <section aria-label="Admins" className="rounded-card border border-surface-edge bg-surface">
          <ul className="divide-y divide-surface-edge">
            {admins.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body">
                    {a.name} {a.you && <Chip tone="accent">You</Chip>}
                  </span>
                  <span className="truncate text-caption text-muted">
                    {a.email} · last signed in {when(a.lastLoginAt)}
                  </span>
                </div>
                {a.status === 'invited' && <Chip tone="warning">Invite pending</Chip>}
                {a.status === 'suspended' && <Chip tone="danger">Suspended</Chip>}
                <Chip tone={a.isSuper ? 'accent' : 'muted'}>{a.isSuper ? 'Super admin' : a.role.name}</Chip>
                {menu(a)}
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Roles" className="flex flex-col gap-2">
          <h2 className="px-1 font-[family-name:var(--font-heading)] text-body">Roles</h2>
          <ul className="divide-y divide-surface-edge rounded-card border border-surface-edge bg-surface">
            {roles.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 p-4">
                <span className="text-body">
                  {r.name} {r.builtIn && <Chip>Built in</Chip>}
                </span>
                <span className="text-caption text-muted">
                  {r.permissions.join(', ')} · {r.admins} {r.admins === 1 ? 'admin' : 'admins'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      {adding && <AddAdminDialog roles={roles} onClose={() => setAdding(false)} onAdded={load} />}
      {pending?.kind === 'role' && (
        <RoleDialog admin={pending.admin} roles={roles} onClose={() => setPending(undefined)} onDone={() => done(`Changed ${pending.admin.name}'s role`)} />
      )}
      {(pending?.kind === 'suspend' || pending?.kind === 'activate' || pending?.kind === 'remove') && (
        <ReasonDialog
          title={`${{ suspend: 'Suspend', activate: 'Re-enable', remove: 'Remove' }[pending.kind]} ${pending.admin.name}?`}
          action={{ suspend: 'Suspend', activate: 'Re-enable', remove: 'Remove admin' }[pending.kind]}
          tone={pending.kind === 'activate' ? 'primary' : 'danger'}
          onConfirm={async (reason) => {
            if (pending.kind === 'remove') await api.removeAdmin(pending.admin.id, reason);
            else await api.updateAdmin(pending.admin.id, { status: pending.kind === 'suspend' ? 'SUSPENDED' : 'ACTIVE', reason });
            done(`${pending.admin.name}: done`);
          }}
          onClose={() => setPending(undefined)}
        />
      )}
      {pending?.kind === 'handover' && (
        <Dialog title={`Hand over super admin to ${pending.admin.name}?`} onClose={() => setPending(undefined)}>
          <p className="text-body text-muted">
            They become the super admin and you become an Owner. Sign in with Google again to confirm it’s you. Every Owner is told.
          </p>
          <GoogleButton
            text="continue_with"
            onToken={async (idToken) => {
              try {
                await api.handover(pending.admin.id, idToken);
                done(`${pending.admin.name} is now the super admin. Sign in again to continue as an Owner.`);
              } catch (e) {
                setError((e as Error).message);
                setPending(undefined);
              }
            }}
          />
          <Button tone="secondary" onClick={() => setPending(undefined)}>
            Cancel
          </Button>
        </Dialog>
      )}
    </>
  );
}

function RoleSelect({ roles, value, onChange }: { roles: Role[]; value: string; onChange: (id: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="px-1 text-label text-muted">Role</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-12 rounded-input border border-surface-edge bg-surface px-4 text-body">
        {roles.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Invites an admin; the console shows the invite link to send them, since no email service is set up. */
function AddAdminDialog({ roles, onClose, onAdded }: { roles: Role[]; onClose: () => void; onAdded: () => void }) {
  const { api } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState(roles.find((r) => r.name === 'Admin')?.id ?? roles[0]?.id ?? '');
  const [link, setLink] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function add() {
    setBusy(true);
    try {
      setLink((await api.inviteAdmin({ name: name.trim(), email: email.trim(), roleId })).signInUrl);
      onAdded();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Add admin" onClose={onClose}>
      {link ? (
        <>
          <p className="text-body text-muted">
            Ask {name} to sign in at this address with the Google account {email}, within 7 days. Their first sign-in accepts the invite.
          </p>
          <input
            readOnly
            value={link}
            aria-label="Console address"
            className="min-h-12 rounded-input border border-surface-edge bg-surface px-4 text-caption"
            onFocus={(e) => e.target.select()}
          />
          <Button onClick={() => navigator.clipboard.writeText(link)}>Copy address</Button>
          <Button tone="secondary" onClick={onClose}>
            Done
          </Button>
        </>
      ) : (
        <>
          <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <Field label="Work email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <RoleSelect roles={roles} value={roleId} onChange={setRoleId} />
          {error && (
            <p role="alert" className="text-label text-danger">
              {error}
            </p>
          )}
          <Button busy={busy} onClick={add}>
            Create invite
          </Button>
          <Button tone="secondary" onClick={onClose}>
            Cancel
          </Button>
        </>
      )}
    </Dialog>
  );
}

function RoleDialog({ admin, roles, onClose, onDone }: { admin: AdminRow; roles: Role[]; onClose: () => void; onDone: () => void }) {
  const { api } = useSession();
  const [roleId, setRoleId] = useState(admin.role.id);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  async function save() {
    try {
      await api.updateAdmin(admin.id, { roleId, reason: reason.trim() });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog title={`Change ${admin.name}'s role`} onClose={onClose}>
      <RoleSelect roles={roles} value={roleId} onChange={setRoleId} />
      <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      {error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
      <Button onClick={save}>Change role</Button>
      <Button tone="secondary" onClick={onClose}>
        Cancel
      </Button>
    </Dialog>
  );
}
