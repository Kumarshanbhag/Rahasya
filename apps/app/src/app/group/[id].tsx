import { Redirect, useLocalSearchParams } from 'expo-router';
import { VaultDesktop } from '@/features/desktop/vault-desktop';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';
import { VaultHome } from '@/features/vault/vault-home';
import { useDesktop } from '@/lib/use-desktop';

/** The vault showing one group and the groups inside it. Needs an open vault, like the vault itself. */
export default function GroupRoute() {
  const { id, new: adding } = useLocalSearchParams<{ id: string; new?: string }>();
  const target = screenFor(useSession((s) => s.status));
  const desktop = useDesktop();
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  return desktop ? <VaultDesktop key={`${id}-${adding}`} groupId={id} start={adding ? { kind: 'add' } : undefined} /> : <VaultHome groupId={id} />;
}
