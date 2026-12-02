'use client';

import { CRYPTO, MASTER_PASSWORD } from '@rahasya/config';
import { fromBase64, openRecoveryKey, ready, rewrapVaultKey, toBase64, wipe } from '@rahasya/crypto';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { PageTop } from '@/components/console-shell';
import { Button, Chip, Dialog, Field, ReasonDialog, when } from '@/components/ui';
import type { RecoveryRequest } from '@/lib/api';
import { GoogleButton } from '@/lib/google';
import { useSession } from '@/lib/session';

type Detail = RecoveryRequest & { waitHours: number };

const pad = (n: number) => String(n).padStart(2, '0');
/** Time left as hours:minutes:seconds, such as 47:59:12. */
function left(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children?: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden
        className={`flex size-8 shrink-0 items-center justify-center rounded-full text-label ${done ? 'bg-accent text-on-accent' : 'bg-soft text-muted'}`}
      >
        {done ? '✓' : n}
      </span>
      <div className="flex flex-col gap-0.5 pb-6">
        <span className="font-[family-name:var(--font-heading)] text-body">
          {title}
          <span className="sr-only">{done ? ', done' : ', not yet'}</span>
        </span>
        {children}
      </div>
    </li>
  );
}

/**
 * One emergency recovery request: who asked and why, then four steps. An admin confirms it with a fresh Google sign-in,
 * which starts the waiting period; the user is told and can cancel throughout. When the wait is over, Recover
 * opens the user's vault key in this browser with the organisation's offline key and sets a new master password.
 */
export default function RecoveryPage() {
  const { id } = useParams<{ id: string }>();
  const { api } = useSession();
  const [request, setRequest] = useState<Detail>();
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [recovered, setRecovered] = useState(false);

  const load = useCallback(() => {
    api.recovery(id).then(setRequest, (e: Error) => setError(e.message));
  }, [api, id]);
  useEffect(load, [load]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const [confirming, setConfirming] = useState(false);
  async function confirm(idToken: string) {
    setBusy(true);
    setError(undefined);
    try {
      await api.confirmRecovery(id, idToken);
      setConfirming(false);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!request) {
    return (
      <>
        <PageTop title="Recovery request" />
        <main className="p-6">
          {error ? (
            <p role="alert" className="text-danger">
              {error}
            </p>
          ) : (
            <p className="text-muted">Loading…</p>
          )}
        </main>
      </>
    );
  }

  const available = request.availableAt ? new Date(request.availableAt).getTime() : undefined;
  const open = request.status === 'pending' || request.status === 'confirmed';
  const waitOver = request.status === 'confirmed' && available !== undefined && now >= available;

  return (
    <>
      <PageTop
        title={`Recovery for ${request.user.email}`}
        subtitle={`Requested ${when(request.createdAt)}`}
        action={
          <Link href="/recovery" className="text-label text-accent">
            All requests
          </Link>
        }
      />
      <main className="grid gap-6 p-5 md:grid-cols-[1fr_320px] md:p-6">
        <section className="flex flex-col gap-4 rounded-card border border-surface-edge bg-surface p-6">
          <div className="flex flex-wrap items-center gap-2">
            {request.status === 'cancelled' && <Chip tone="danger">Cancelled{request.cancelledBy === 'user' ? ' by the user' : ''}</Chip>}
            {request.status === 'used' && <Chip tone="success">Recovered</Chip>}
            {request.status === 'pending' && <Chip tone="warning">Waiting for a security key</Chip>}
            {request.status === 'confirmed' && <Chip tone="warning">{waitOver ? 'Ready to recover' : 'Waiting period'}</Chip>}
          </div>
          <ol>
            <Step n={1} title="Requested" done>
              <span className="text-label text-muted">by {request.requestedBy.name}</span>
              <span className="text-body">{request.reason}</span>
            </Step>
            <Step n={2} title="Confirmed by an admin" done={!!request.confirmedAt}>
              {request.confirmedBy && (
                <span className="text-label text-muted">
                  by {request.confirmedBy.name}, {when(request.confirmedAt)}
                </span>
              )}
            </Step>
            <Step n={3} title={`${request.waitHours}-hour wait, which the user can cancel`} done={waitOver || request.status === 'used'}>
              {request.status === 'confirmed' && available !== undefined && (
                <span className="font-[family-name:var(--font-mono)] text-body text-warning" aria-live="off">
                  {waitOver ? 'The wait is over' : `${left(available - now)} left`}
                </span>
              )}
            </Step>
            <Step n={4} title="Recovered with a new master password" done={request.status === 'used'}>
              {request.usedAt && <span className="text-label text-muted">{when(request.usedAt)}</span>}
            </Step>
          </ol>
          {error && (
            <p role="alert" className="text-label text-danger">
              {error}
            </p>
          )}
          {recovered && (
            <p role="status" className="text-label text-success">
              Recovered. Give {request.user.email} their new master password in person. They’ve been signed out everywhere and should change it once they’re
              back in.
            </p>
          )}
          {open && (
            <div className="flex flex-wrap gap-3 border-t border-surface-edge pt-4">
              {request.status === 'pending' ? (
                <Button tone="privileged" busy={busy} onClick={() => setConfirming(true)}>
                  Confirm with Google
                </Button>
              ) : (
                <Button tone="privileged" disabled={!waitOver} onClick={() => setRecovering(true)}>
                  Recover account
                </Button>
              )}
              <Button tone="secondary" onClick={() => setCancelling(true)}>
                Cancel request
              </Button>
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <div className="rounded-card border border-surface-edge bg-surface p-5">
            <h2 className="mb-2 font-[family-name:var(--font-heading)] text-body">Safeguards</h2>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-label text-muted">
              <li>Only users who turned recovery on can be recovered.</li>
              <li>An admin confirms with a fresh Google sign-in before the wait starts.</li>
              <li>The user is told, and can cancel at any time until it’s done.</li>
              <li>Every step is in the audit log.</li>
            </ul>
          </div>
          <div className="rounded-card border border-warning/40 bg-warning/10 p-5">
            <h2 className="mb-2 font-[family-name:var(--font-heading)] text-body">The server cannot decrypt</h2>
            <p className="text-label text-muted">
              The user’s vault key is sealed to your organisation’s offline key. It is opened only in this browser, during Recover, and never sent anywhere.
            </p>
          </div>
        </aside>
      </main>

      {confirming && (
        <Dialog title="Confirm this recovery" onClose={() => setConfirming(false)}>
          <p className="text-body text-muted">
            Sign in with Google again to confirm it’s you. The {request.waitHours}-hour wait starts now, and {request.user.email} is told.
          </p>
          <GoogleButton text="continue_with" onToken={confirm} />
          {error && (
            <p role="alert" className="text-label text-danger">
              {error}
            </p>
          )}
        </Dialog>
      )}
      {cancelling && (
        <ReasonDialog
          title="Cancel this recovery?"
          action="Cancel request"
          tone="danger"
          onConfirm={async (reason) => {
            await api.cancelRecovery(id, reason);
            load();
          }}
          onClose={() => setCancelling(false)}
        />
      )}
      {recovering && (
        <RecoverDialog
          id={id}
          email={request.user.email}
          onClose={() => setRecovering(false)}
          onDone={() => {
            setRecovering(false);
            setRecovered(true);
            load();
          }}
        />
      )}
    </>
  );
}

/**
 * The last step, all in this browser: the organisation's offline key opens the sealed vault key, the new master
 * password wraps it again, and only what the password derives goes to the server. The keys are wiped afterwards.
 */
function RecoverDialog({ id, email, onClose, onDone }: { id: string; email: string; onClose: () => void; onDone: () => void }) {
  const { api } = useSession();
  const [orgKey, setOrgKey] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function recover() {
    if (password.length < MASTER_PASSWORD.minLength) return setError(`Use at least ${MASTER_PASSWORD.minLength} characters`);
    if (password !== confirm) return setError('The passwords don’t match');
    setError(undefined);
    setBusy(true);
    let privateKey: Uint8Array | undefined;
    let vaultKey: Uint8Array | undefined;
    let fresh: ReturnType<typeof rewrapVaultKey> | undefined;
    try {
      await ready();
      const { sealedKey } = await api.recoveryPackage(id);
      privateKey = fromBase64(orgKey.trim());
      vaultKey = openRecoveryKey(fromBase64(sealedKey), privateKey);
      fresh = rewrapVaultKey(password, vaultKey, { ...CRYPTO.argon2 });
      await api.completeRecovery(id, {
        authKey: toBase64(fresh.authKey),
        kdfSalt: toBase64(fresh.kdfSalt),
        kdfParams: fresh.kdfParams,
        wrappedVaultKey: toBase64(fresh.wrappedVaultKey),
      });
      onDone();
    } catch (e) {
      setError((e as Error).message || 'That recovery key couldn’t be read');
      setBusy(false);
    } finally {
      if (privateKey) wipe(privateKey);
      if (vaultKey) wipe(vaultKey);
      if (fresh) wipe(fresh.authKey);
    }
  }

  return (
    <Dialog title={`Recover ${email}`} onClose={onClose}>
      <p className="text-label text-muted">
        Paste the organisation’s offline recovery key, then choose a new master password for the user. Both stay in this browser.
      </p>
      <Field label="Organisation recovery key" type="password" autoComplete="off" value={orgKey} onChange={(e) => setOrgKey(e.target.value)} />
      <Field
        label="New master password for the user"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Field label="Confirm new master password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
      <Button tone="privileged" busy={busy} onClick={recover}>
        Recover account
      </Button>
      <Button tone="secondary" onClick={onClose}>
        Cancel
      </Button>
    </Dialog>
  );
}
