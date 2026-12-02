import { Redirect, Stack, usePathname } from 'expo-router';
import { useSession } from '@/features/session';

/** Setup steps after the master password need the vault just made to be open; anyone else goes to the start. */
export default function SetupLayout() {
  const status = useSession((s) => s.status);
  const first = usePathname() === '/setup';
  if (status === 'loading') return null;
  if (!first && status !== 'unlocked') return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
