import { type Href, Redirect, Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';
import { useDesktop } from '@/lib/use-desktop';

/**
 * Entry pages need an open vault; anyone else goes to sign in or unlock. A desktop browser shows entries in the
 * vault's own pane, so a link to one (from security health, or "Use password") opens it there.
 */
export default function EntryLayout() {
  const target = screenFor(useSession((s) => s.status));
  const desktop = useDesktop();
  const path = usePathname();
  const { group } = useGlobalSearchParams<{ group?: string }>();
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  if (desktop) {
    const [, , id, edit] = path.split('/');
    const href = id === 'new' ? (group ? `/group/${group}?new=1` : '/?new=1') : `/?entry=${id}${edit === 'edit' ? '&edit=1' : ''}`;
    return <Redirect href={href as Href} />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
