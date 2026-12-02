'use client';

import type { AdminPermission } from '@rahasya/config';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { Orb } from '@/components/ui';
import { useSession } from '@/lib/session';

type Item = { href: string; label: string; short?: string; permission: AdminPermission; badge?: boolean };

// TODO(spec): the sidebar lists Policies and Settings too, but no screen is specified for either; they're left out.
const RECOUNT_MS = 60_000;

const ITEMS: Item[] = [
  { href: '/users', label: 'Users', permission: 'users.view' },
  { href: '/recovery', label: 'Recovery', permission: 'recovery', badge: true },
  { href: '/audit', label: 'Audit log', short: 'Audit', permission: 'audit.view' },
  { href: '/admins', label: 'Admins and roles', short: 'Admins', permission: 'admins.manage' },
];

/**
 * The console's frame: a sidebar on wide screens (sections, profile and sign out at the foot) and a floating bar
 * along the bottom on phones. Sections the admin's role can't use are hidden; the API refuses them anyway.
 */
export function ConsoleShell({ children }: { children: ReactNode }) {
  const { admin, api, can, signOut } = useSession();
  const path = usePathname();
  const [openRecoveries, setOpenRecoveries] = useState(0);
  const items = ITEMS.filter((i) => can(i.permission));

  // Counted again on every page change and each minute, so requests other admins start or finish show up.
  useEffect(() => {
    if (!can('recovery')) return;
    const count = () =>
      api.recoveries('open').then(
        (r) => setOpenRecoveries(r.length),
        () => {},
      );
    count();
    const every = setInterval(count, RECOUNT_MS);
    return () => clearInterval(every);
  }, [api, can, path]);

  const link = (item: Item, compact: boolean) => {
    const active = path.startsWith(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-11 items-center justify-between gap-2 rounded-row px-3 text-label ${active ? 'bg-selected text-accent' : 'text-foreground'} ${compact ? 'flex-1 justify-center' : ''}`}
      >
        <span>{compact ? (item.short ?? item.label) : item.label}</span>
        {item.badge && openRecoveries > 0 && (
          <span aria-label={`${openRecoveries} open`} className="rounded-full bg-warning px-2 text-caption text-on-accent">
            {openRecoveries}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col border-r border-surface-edge bg-surface p-4 md:flex">
        <div className="mb-6 flex items-center gap-3 px-2">
          <Orb size={32} />
          <span className="font-[family-name:var(--font-heading)] text-body">Rahasya Admin</span>
        </div>
        <nav aria-label="Sections" className="flex flex-col gap-1">
          {items.map((i) => link(i, false))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-surface-edge px-2 pt-4">
          <span className="truncate text-label text-foreground">{admin?.name}</span>
          <span className="truncate text-caption text-muted">
            {admin?.isSuper ? 'Super admin' : admin?.role} · {admin?.email}
          </span>
          <button onClick={signOut} className="mt-2 min-h-10 self-start text-label text-accent">
            Sign out
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-0">{children}</div>
      <nav aria-label="Sections" className="fixed inset-x-4 bottom-4 flex gap-1 rounded-full border border-surface-edge bg-surface p-1.5 shadow-lg md:hidden">
        {/* TODO(spec): the phone bar's fourth item is Settings, holding Admins and roles; with no Settings screen specified, it opens Admins directly. */}
        {items.map((i) => link(i, true))}
      </nav>
    </div>
  );
}

/** The bar across the top of each section: title, subtitle, search and the main action. */
export function PageTop({ title, subtitle, search, action }: { title: string; subtitle?: string; search?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-4 border-b border-surface-edge px-5 py-3 md:px-6">
      <div className="min-w-0 flex-1">
        <h1 className="font-[family-name:var(--font-heading)] text-title">{title}</h1>
        {subtitle && <p className="text-label text-muted">{subtitle}</p>}
      </div>
      {search}
      {action}
    </header>
  );
}
