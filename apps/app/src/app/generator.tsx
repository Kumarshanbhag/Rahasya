import { Redirect } from 'expo-router';
import { GeneratorScreen } from '@/features/generator/generator-screen';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';
import { DesktopShell } from '@/features/desktop/desktop-shell';
import { useDesktop } from '@/lib/use-desktop';

/** The password generator needs an open vault: "Use password" saves into it. Anyone else goes to welcome or unlock. */
export default function GeneratorRoute() {
  const target = screenFor(useSession((s) => s.status));
  const desktop = useDesktop();
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  return desktop ? (
    <DesktopShell section="generator">
      <GeneratorScreen />
    </DesktopShell>
  ) : (
    <GeneratorScreen />
  );
}
