import { Redirect, useLocalSearchParams } from 'expo-router';
import { VaultDesktop } from '@/features/desktop/vault-desktop';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';
import { VaultHome } from '@/features/vault/vault-home';
import { useDesktop } from '@/lib/use-desktop';

/**
 * The vault. Anyone without an open vault is sent to welcome or unlock instead. A desktop browser gets the
 * three-pane layout; `show=favourites`, `entry`, `edit` and `new` in the address set what it starts on.
 */
export default function VaultRoute() {
  const target = screenFor(useSession((s) => s.status));
  const desktop = useDesktop();
  const { show, entry, edit, new: adding } = useLocalSearchParams<{ show?: string; entry?: string; edit?: string; new?: string }>();
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  if (!desktop) return <VaultHome />;
  const start = adding ? ({ kind: 'add' } as const) : entry ? ({ kind: edit ? 'edit' : 'view', id: entry } as const) : undefined;
  return <VaultDesktop key={`${show}-${entry}-${edit}-${adding}`} favourites={show === 'favourites'} start={start} />;
}
