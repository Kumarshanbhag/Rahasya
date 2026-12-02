import { Redirect } from 'expo-router';
import { HealthScreen } from '@/features/health/health-screen';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';
import { DesktopShell } from '@/features/desktop/desktop-shell';
import { useDesktop } from '@/lib/use-desktop';

/** Security health reads the decrypted vault, so it needs an open one; anyone else goes to welcome or unlock. */
export default function HealthRoute() {
  const target = screenFor(useSession((s) => s.status));
  const desktop = useDesktop();
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  return desktop ? (
    <DesktopShell section="health">
      <HealthScreen />
    </DesktopShell>
  ) : (
    <HealthScreen />
  );
}
