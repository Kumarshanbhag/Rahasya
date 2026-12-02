import { Redirect } from 'expo-router';
import { HealthScreen } from '@/features/health/health-screen';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';

/** Security health reads the decrypted vault, so it needs an open one; anyone else goes to the start or unlock. */
export default function HealthRoute() {
  const target = screenFor(useSession((s) => s.status));
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  return <HealthScreen />;
}
