import { Redirect } from 'expo-router';
import { SetupPasswordScreen } from '@/features/onboarding/setup-password-screen';
import { useSession } from '@/features/session';

export default function SetupRoute() {
  const status = useSession((s) => s.status);
  if (status === 'loading') return null;
  return status === 'no-vault' ? <SetupPasswordScreen /> : <Redirect href="/" />;
}
