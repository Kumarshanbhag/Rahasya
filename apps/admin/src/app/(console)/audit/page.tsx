'use client';

import { useEffect, useState } from 'react';
import { PageTop } from '@/components/console-shell';
import { Button, Chip, SearchBox, when } from '@/components/ui';
import type { AuditCategory, AuditEntry } from '@/lib/api';
import { useSession } from '@/lib/session';

const CATEGORIES: { value?: AuditCategory; label: string }[] = [
  { label: 'All' },
  { value: 'signin', label: 'Sign-in' },
  { value: 'admin', label: 'Admin' },
  { value: 'emergency', label: 'Emergency' },
];
const RESULT_TONE: Record<string, 'success' | 'danger' | 'warning'> = { success: 'success', failed: 'danger', blocked: 'warning' };

/** Days for grouping, such as "Mon, 12 Oct 2026". */
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Everything that happened, newest first: who did what to whom, from where, and whether it worked. The log can't
 * be changed after the fact, and each entry carries a hash of the one before; "Log chain verified" means every hash
 * was recomputed and matched. Emergency events are tinted amber. Export saves the current view as CSV.
 */
export default function AuditPage() {
  const { api } = useSession();
  const [category, setCategory] = useState<AuditCategory>();
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [chain, setChain] = useState<{ verified: boolean; checked: number }>();
  const [error, setError] = useState<string>();
  const query = { category, search: search.trim() || undefined };

  useEffect(() => {
    api.verifyAudit().then(setChain, (e: Error) => setError(e.message));
  }, [api]);
  useEffect(() => {
    api.audit({ category, search: search.trim() || undefined }).then(
      (page) => {
        setEntries(page.entries);
        setNext(page.nextBefore);
      },
      (e: Error) => setError(e.message),
    );
  }, [api, category, search]);

  async function more() {
    const page = await api.audit({ ...query, before: next ?? undefined });
    setEntries((list) => [...list, ...page.entries]);
    setNext(page.nextBefore);
  }

  async function exportCsv() {
    const csv = await api.exportAudit(query);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = 'rahasya-audit-log.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const days = entries.reduce<[string, AuditEntry[]][]>((groups, e) => {
    const d = day(e.at);
    const last = groups.at(-1);
    if (last?.[0] === d) last[1].push(e);
    else groups.push([d, [e]]);
    return groups;
  }, []);

  return (
    <>
      <PageTop
        title="Audit log"
        subtitle="Every sign-in and admin action, in order"
        search={<SearchBox label="Search the log" value={search} onChange={setSearch} />}
        action={
          <Button tone="secondary" onClick={exportCsv}>
            Export CSV
          </Button>
        }
      />
      <main className="flex flex-col gap-4 p-5 md:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.label}
                aria-pressed={category === c.value}
                onClick={() => setCategory(c.value)}
                className={`min-h-10 rounded-full px-4 text-label ${category === c.value ? 'bg-accent text-on-accent' : 'border border-surface-edge bg-surface'}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <span className="ml-auto" role="status">
            {chain && (chain.verified ? <Chip tone="success">✓ Log chain verified ({chain.checked})</Chip> : <Chip tone="danger">Log chain broken</Chip>)}
          </span>
        </div>
        {error && (
          <p role="alert" className="text-label text-danger">
            {error}
          </p>
        )}
        {entries.length === 0 && !error && <p className="py-10 text-center text-body text-muted">Nothing logged yet.</p>}

        {days.map(([d, list]) => (
          <section key={d} className="flex flex-col gap-2">
            <h2 className="px-1 text-caption text-muted">{d}</h2>
            <table className="hidden w-full table-fixed border-collapse text-left text-label md:table">
              <colgroup>
                <col className="w-20" />
                <col className="w-[22%]" />
                <col className="w-[18%]" />
                <col className="w-[22%]" />
                <col />
                <col className="w-28" />
              </colgroup>
              <thead className="sr-only">
                <tr>
                  {['Time', 'Who', 'Action', 'Target', 'Device', 'Result'].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id} className={`border-b border-surface-edge ${e.category === 'emergency' ? 'bg-warning/10' : ''}`}>
                    <td className="px-3 py-2 text-muted">{new Date(e.at).toLocaleTimeString(undefined, { timeStyle: 'short' })}</td>
                    <td className="truncate px-3 py-2">{e.actor.label}</td>
                    <td className="px-3 py-2 font-[family-name:var(--font-mono)] text-caption">{e.action}</td>
                    <td className="truncate px-3 py-2">{e.target.label}</td>
                    <td className="px-3 py-2 text-muted">{e.device ?? '—'}</td>
                    <td className="px-3 py-2">
                      <Chip tone={RESULT_TONE[e.result] ?? 'muted'}>{e.result}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-surface-edge rounded-card border border-surface-edge bg-surface md:hidden">
              {list.map((e) => (
                <li key={e.id} className={`flex flex-col gap-1 p-4 ${e.category === 'emergency' ? 'bg-warning/10' : ''}`}>
                  <span className="text-body">
                    {e.action} · {e.target.label}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-caption text-muted">
                    {e.actor.label} · {when(e.at)} <Chip tone={RESULT_TONE[e.result] ?? 'muted'}>{e.result}</Chip>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {next && (
          <Button tone="secondary" onClick={more} className="self-center">
            Show older entries
          </Button>
        )}
      </main>
    </>
  );
}
