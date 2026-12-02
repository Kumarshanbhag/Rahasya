import { Redirect } from 'expo-router';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';
import { TrashScreen } from '@/features/vault/trash-screen';

/** Trash needs an open vault; anyone else goes to welcome or unlock. */
export default function TrashRoute() {
  const target = screenFor(useSession((s) => s.status));
  if (target === null) return null;
  return target === '/' ? <TrashScreen /> : <Redirect href={target} />;
}
