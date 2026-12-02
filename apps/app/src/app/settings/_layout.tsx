import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';
import { DesktopShell } from '@/features/desktop/desktop-shell';
import { useDesktop } from '@/lib/use-desktop';

/** Settings pages need an open vault; anyone else goes to sign in or unlock. On a desktop they sit beside the sidebar. */
export default function SettingsLayout() {
  const target = screenFor(useSession((s) => s.status));
  const desktop = useDesktop();
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  const pages = <Stack screenOptions={{ headerShown: false }} />;
  return desktop ? <DesktopShell section="settings">{pages}</DesktopShell> : pages;
}
