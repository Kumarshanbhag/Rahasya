import { useLocalSearchParams } from 'expo-router';
import { FingerprintSetupScreen } from '@/features/onboarding/fingerprint-setup-screen';

/** After setting up a vault the first backup comes next; after a restore, the vault itself. */
export default function SetupFingerprintRoute() {
  const { after } = useLocalSearchParams<{ after?: string }>();
  return <FingerprintSetupScreen next={after === 'restore' ? '/' : '/setup/backup'} />;
}
