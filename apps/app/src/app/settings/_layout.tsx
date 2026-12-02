import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';

/** Settings pages need an open vault; anyone else goes to unlock or the start. */
export default function SettingsLayout() {
  const target = screenFor(useSession((s) => s.status));
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
