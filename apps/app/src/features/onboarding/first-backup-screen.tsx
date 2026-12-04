import { EVENT, track } from '@rahasya/analytics';
import { Button, GlassOrb, Screen } from '@rahasya/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { exportBackup } from '@/features/backup/backup-actions';
import { session } from '@/features/session';

/** Setup is done: counts what was chosen along the way (never anything about the vault itself). */
function setupDone(firstBackup: 'now' | 'later') {
  const saved = session.getState().savedVault();
  track(EVENT.SETUP_COMPLETED, {
    recovery_key: saved.recoveryWrappedVaultKey ? 'created' : 'skipped',
    fingerprint: saved.fingerprint ? 'on' : 'off',
    first_backup: firstBackup,
  });
  router.replace('/');
}

/** The last setup step: a first backup, so a lost phone never means a lost vault. Can be left for later. */
export function FirstBackupScreen() {
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

  async function backUp() {
    setWorking(true);
    setError(undefined);
    try {
      if (await exportBackup()) return setupDone('now');
    } catch (e) {
      setError((e as Error).message);
    }
    setWorking(false);
  }

  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-4">
        <GlassOrb />
        <Text accessibilityRole="header" className="text-center font-heading text-page text-foreground">
          Make your first backup
        </Text>
        <Text className="text-center font-body text-body text-muted">
          Your vault lives only on this phone. A backup is one encrypted file you save to Google Drive, Downloads or a USB stick; it opens only with your master
          password or recovery key.
        </Text>
        {error && (
          <Text accessibilityLiveRegion="polite" className="text-center font-body text-label text-danger">
            {error}
          </Text>
        )}
      </View>
      <View className="gap-3">
        <Button title="Back up now" onPress={backUp} loading={working} />
        <Button title="Later" variant="link" onPress={() => setupDone('later')} />
      </View>
    </Screen>
  );
}
