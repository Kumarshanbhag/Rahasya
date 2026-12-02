import { Redirect, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';
import { VaultHome } from '@/features/vault/vault-home';

/** The vault showing one group and the groups inside it. Needs an open vault, like the vault itself. */
export default function GroupRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const target = screenFor(useSession((s) => s.status));
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  return <VaultHome groupId={id} />;
}
