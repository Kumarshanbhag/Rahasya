import { Redirect } from 'expo-router';
import { GeneratorScreen } from '@/features/generator/generator-screen';
import { useSession } from '@/features/session';
import { screenFor } from '@/features/session/entry';

/** The password generator needs an open vault: "Use password" saves into it. Anyone else goes to the start or unlock. */
export default function GeneratorRoute() {
  const target = screenFor(useSession((s) => s.status));
  if (target === null) return null;
  if (target !== '/') return <Redirect href={target} />;
  return <GeneratorScreen />;
}
