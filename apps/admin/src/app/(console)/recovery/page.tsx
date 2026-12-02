'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageTop } from '@/components/console-shell';
import { Chip, when } from '@/components/ui';
import type { RecoveryRequest } from '@/lib/api';
import { useSession } from '@/lib/session';

const STATUS: Record<RecoveryRequest['status'], { text: string; tone: 'warning' | 'success' | 'danger' }> = {
  pending: { text: 'Waiting for a security key', tone: 'warning' },
  confirmed: { text: 'Waiting period', tone: 'warning' },
  used: { text: 'Recovered', tone: 'success' },
  cancelled: { text: 'Cancelled', tone: 'danger' },
};

/** Emergency recovery requests, open ones first. A request is started from the user's row on the Users page. */
export default function RecoveryListPage() {
  const { api } = useSession();
  const [all, setAll] = useState(false);
  const [requests, setRequests] = useState<RecoveryRequest[]>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    api.recoveries(all ? 'all' : 'open').then(setRequests, (e: Error) => setError(e.message));
  }, [api, all]);

  return (
    <>
      <PageTop title="Recovery" subtitle="Getting users back in after a lost master password" />
      <main className="flex flex-col gap-4 p-5 md:p-6">
        <div role="group" aria-label="Show" className="flex gap-2">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              aria-pressed={all === value}
              onClick={() => setAll(value)}
              className={`min-h-10 rounded-full px-4 text-label ${all === value ? 'bg-accent text-on-accent' : 'border border-surface-edge bg-surface'}`}
            >
              {value ? 'All' : 'Open'}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-label text-danger">
            {error}
          </p>
        )}
        {requests?.length === 0 && (
          <p className="py-10 text-center text-body text-muted">No {all ? '' : 'open '}requests. Start one from a user’s menu on Users.</p>
        )}
        {requests && requests.length > 0 && (
          <ul className="divide-y divide-surface-edge rounded-card border border-surface-edge bg-surface">
            {requests.map((r) => (
              <li key={r.id}>
                <Link href={`/recovery/${r.id}`} className="flex flex-wrap items-center gap-3 p-4 hover:bg-soft">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-body">{r.user.email}</span>
                    <span className="truncate text-caption text-muted">
                      {r.reason} · asked by {r.requestedBy.name}, {when(r.createdAt)}
                    </span>
                  </span>
                  <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].text}</Chip>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
