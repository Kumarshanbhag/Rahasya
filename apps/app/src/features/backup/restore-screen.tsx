import { EVENT, track } from '@rahasya/analytics';
import { wipe } from '@rahasya/crypto';
import { Button, Screen, StrengthMeter, TextField } from '@rahasya/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { checkMasterPassword } from '@/features/onboarding/master-password';
import { type CheckedBackup, unlockBackup, unlockBackupWithRecoveryKey } from './backup';
import { chooseBackup, restoreBackup } from './backup-actions';

type Step = 'pick' | 'password' | 'recovery';

const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Restoring on a new phone: pick the backup file, which is checked before anything is written, then open it with
 * its master password, or with the recovery key and a new master password. The vault, its master password and
 * settings come with it; fingerprint unlock is offered next.
 */
export function RestoreScreen() {
  const [step, setStep] = useState<Step>('pick');
  const [backup, setBackup] = useState<CheckedBackup>();
  const [password, setPassword] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);
  const strength = checkMasterPassword(newPassword);

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setError(undefined);
    try {
      await nextFrame();
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }

  const pick = () =>
    run(async () => {
      const found = await chooseBackup();
      if (!found) return;
      setBackup(found);
      setStep('password');
    });

  // Counts how restores go: which secret opened the backup, and whether it failed on that secret or on the file.
  async function restoreWith(unlockedWith: 'master password' | 'recovery key', unlock: () => Uint8Array, replacement?: string) {
    let vaultKey: Uint8Array;
    try {
      vaultKey = unlock();
    } catch (e) {
      track(EVENT.BACKUP_RESTORED, { unlocked_with: unlockedWith, result: 'wrong password' });
      throw e;
    }
    try {
      await restoreBackup(backup!, vaultKey, replacement);
    } catch (e) {
      wipe(vaultKey);
      track(EVENT.BACKUP_RESTORED, { unlocked_with: unlockedWith, result: 'failed checks' });
      throw e;
    }
    track(EVENT.BACKUP_RESTORED, { unlocked_with: unlockedWith, result: 'success' });
    router.replace('/setup/fingerprint?after=restore');
  }

  const withPassword = () => run(() => restoreWith('master password', () => unlockBackup(backup!, password)));

  const withRecoveryKey = () =>
    run(async () => {
      if (strength.problem) throw new Error(strength.problem);
      if (confirm !== newPassword) throw new Error("The new passwords don't match");
      await restoreWith('recovery key', () => unlockBackupWithRecoveryKey(backup!, recoveryKey), newPassword);
    });

  const header = backup?.header;
  const about = header && (
    <View className="gap-1 rounded-card border border-surface-edge bg-surface p-4">
      <Text className="font-heading text-body text-foreground">
        {header.entryCount} {header.entryCount === 1 ? 'entry' : 'entries'}
      </Text>
      <Text className="font-body text-label text-muted">
        Backed up {new Date(header.createdAt).toLocaleString()} {header.device ? `on ${header.device}` : ''}
      </Text>
    </View>
  );
  const problem = error && (
    <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
      {error}
    </Text>
  );

  if (step === 'recovery') {
    return (
      <Screen layout="top">
        <View className="gap-6">
          <Text accessibilityRole="header" className="font-heading text-page text-foreground">
            Use your recovery key
          </Text>
          {about}
          <TextField label="Recovery key" value={recoveryKey} onChangeText={setRecoveryKey} autoCapitalize="characters" secret />
          <Text className="font-body text-body text-muted">Then choose a new master password for this vault.</Text>
          <View className="gap-3">
            <TextField label="New master password" value={newPassword} onChangeText={setNewPassword} secret autoComplete="new-password" />
            {newPassword.length > 0 && <StrengthMeter score={strength.score} />}
          </View>
          <TextField label="Confirm new master password" value={confirm} onChangeText={setConfirm} secret autoComplete="new-password" />
          {problem}
          <Button title="Restore vault" onPress={withRecoveryKey} loading={working} disabled={!recoveryKey || !newPassword} />
          <Button title="I know the master password" variant="link" onPress={() => setStep('password')} />
        </View>
      </Screen>
    );
  }

  if (step === 'password') {
    return (
      <Screen layout="top">
        <View className="gap-6">
          <Text accessibilityRole="header" className="font-heading text-page text-foreground">
            Open the backup
          </Text>
          {about}
          <TextField
            label="Master password"
            value={password}
            onChangeText={setPassword}
            secret
            autoComplete="current-password"
            onSubmitEditing={withPassword}
          />
          {problem}
          <Button title="Restore vault" onPress={withPassword} loading={working} disabled={!password} />
          {header?.recoveryWrappedVaultKey && <Button title="Forgot master password? Use recovery key" variant="link" onPress={() => setStep('recovery')} />}
          <Button title="Choose another file" variant="link" onPress={pick} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View className="flex-1 justify-center gap-4">
        <Text accessibilityRole="header" className="font-heading text-page text-foreground">
          Restore from backup
        </Text>
        <Text className="font-body text-body text-muted">
          Choose a Rahasya backup file (.rhs) from Google Drive, Downloads or a USB stick. It’s checked before anything is written to this phone.
        </Text>
        {problem}
      </View>
      <View className="gap-3">
        <Button title="Choose backup file" onPress={pick} loading={working} />
        <Button title="Back" variant="link" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
