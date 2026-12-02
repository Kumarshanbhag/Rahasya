import { Button, GlassOrb, Screen } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSession } from '@/features/session';

/**
 * Offers fingerprint unlock after setting up or restoring a vault. The vault key goes into the Android Keystore,
 * where only a strong fingerprint can release it. `next` is where to go after: the first backup during setup, the
 * vault after a restore.
 */
export function FingerprintSetupScreen({ next }: { next: '/setup/backup' | '/' }) {
  const fingerprintAvailable = useSession((s) => s.fingerprintAvailable);
  const setFingerprint = useSession((s) => s.setFingerprint);
  const [available, setAvailable] = useState<boolean>();
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    fingerprintAvailable()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, [fingerprintAvailable]);

  async function turnOn() {
    setWorking(true);
    setError(undefined);
    try {
      await setFingerprint(true);
      router.replace(next);
    } catch (e) {
      setError((e as Error).message);
      setWorking(false);
    }
  }

  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-4">
        <GlassOrb />
        <Text accessibilityRole="header" className="text-center font-heading text-page text-foreground">
          Unlock with your fingerprint
        </Text>
        <Text className="text-center font-body text-body text-muted">
          {available === false
            ? 'This phone has no strong fingerprint sensor set up. You can turn it on later in Settings once it has.'
            : 'Open your vault in a second. Your master password is still asked for after the phone restarts, once a week, and after 5 failed tries.'}
        </Text>
        {error && (
          <Text accessibilityLiveRegion="polite" className="text-center font-body text-label text-danger">
            {error}
          </Text>
        )}
      </View>
      <View className="gap-3">
        {available && <Button title="Turn on fingerprint unlock" onPress={turnOn} loading={working} />}
        <Button title={available ? 'Not now' : 'Continue'} variant={available ? 'link' : 'primary'} onPress={() => router.replace(next)} />
      </View>
    </Screen>
  );
}
