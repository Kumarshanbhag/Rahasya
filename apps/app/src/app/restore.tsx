import { Redirect } from 'expo-router';
import { RestoreScreen } from '@/features/backup/restore-screen';
import { useSession } from '@/features/session';

/** Restoring is for a phone with no vault yet; one that has a vault updates from a backup in Settings instead. */
export default function RestoreRoute() {
  const status = useSession((s) => s.status);
  if (status === 'loading') return null;
  return status === 'no-vault' ? <RestoreScreen /> : <Redirect href="/" />;
}
