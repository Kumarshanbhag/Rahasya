import { showToast } from '@rahasya/motion';
import { Button, Screen, SettingsRow, SettingsSection, TextField } from '@rahasya/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PageHeader } from '@/features/settings/page-header';
import { useSession } from '@/features/session';
import { useVault } from '@/features/vault';
import type { CheckedBackup } from './backup';
import { chooseBackup, exportBackup, isOtherVault, replaceWithBackup, updateFromBackup } from './backup-actions';

type Action = 'export' | 'update';

const count = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

/**
 * Backup and restore, from Settings. Exporting writes one encrypted file wherever the person chooses and checks it
 * by reading it back. Updating from a backup brings in another phone's changes: the newer edit wins and nothing is
 * lost. Both first ask for the fingerprint, or the master password. A backup of a different vault can't be merged:
 * after a warning, it can replace this phone's vault instead, opened with that backup's own master password.
 * TODO(spec): backup progress is to reuse the vault's sync animation; for now the buttons show a spinner.
 */
export function BackupScreen() {
  const fingerprint = useSession((s) => s.fingerprint);
  const confirm = useSession((s) => s.confirm);
  const adoptPassword = useSession((s) => s.adoptPassword);
  const lastBackup = useSession((s) => s.lastBackup);
  const [asking, setAsking] = useState<Action>();
  const [password, setPassword] = useState('');
  const [newerBackup, setNewerBackup] = useState<CheckedBackup>();
  const [backupPassword, setBackupPassword] = useState('');
  const [otherVault, setOtherVault] = useState<CheckedBackup>();
  const [otherPassword, setOtherPassword] = useState('');
  const entriesHere = useVault((s) => Object.keys(s.entries).length);
  const [working, setWorking] = useState<Action | 'password' | 'replace'>();
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  async function run(action: Action | 'password' | 'replace', work: () => Promise<string | null>) {
    setWorking(action);
    setMessage(undefined);
    try {
      const text = await work();
      if (text) setMessage({ text });
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    } finally {
      setWorking(undefined);
    }
  }

  const go = (action: Action) =>
    run(action, async () => {
      if (action === 'export') {
        const done = await exportBackup();
        return done && `Backup saved and checked: ${done.entries} ${done.entries === 1 ? 'entry' : 'entries'}.`;
      }
      const backup = await chooseBackup();
      if (!backup) return null;
      if (isOtherVault(backup)) {
        setOtherVault(backup);
        return null;
      }
      const result = await updateFromBackup(backup);
      if (result.passwordChanged) setNewerBackup(backup);
      return `Updated from backup: ${result.added} added, ${result.updated} updated, ${result.removed} removed.`;
    });

  async function start(action: Action) {
    setMessage(undefined);
    if (fingerprint === 'ready' && (await confirm())) return go(action);
    setAsking(action);
  }

  async function confirmWithPassword() {
    const action = asking!;
    setWorking(action);
    const ok = await confirm(password).catch(() => false);
    setWorking(undefined);
    if (!ok) return setMessage({ text: 'Incorrect master password', error: true });
    setAsking(undefined);
    setPassword('');
    go(action);
  }

  const switchPassword = () =>
    run('password', async () => {
      await adoptPassword(newerBackup!.header, backupPassword);
      setNewerBackup(undefined);
      setBackupPassword('');
      return 'This phone now uses the newer master password.';
    });

  const replace = () =>
    run('replace', async () => {
      await replaceWithBackup(otherVault!, otherPassword);
      setOtherPassword('');
      setOtherVault(undefined);
      showToast('Vault replaced with the backup');
      router.replace('/');
      return null;
    });

  if (otherVault) {
    const { header } = otherVault;
    return (
      <Screen layout="top">
        <View className="gap-6">
          <PageHeader title="Replace this vault?" />
          <View className="gap-2 rounded-card border border-danger bg-danger-soft p-4">
            <Text className="font-heading text-body text-foreground">This backup is from a different vault</Text>
            <Text className="font-body text-label text-foreground">
              It can’t be merged with the vault on this phone. Replacing deletes everything here ({count(entriesHere)}) and uses the backup instead (
              {count(header.entryCount)}, backed up {new Date(header.createdAt).toLocaleDateString()}). This can’t be undone. Fingerprint unlock turns off, and
              the backup’s master password opens the vault from now on.
            </Text>
          </View>
          <Button title="Export this vault first" variant="secondary" onPress={() => go('export')} loading={working === 'export'} disabled={!!working} />
          <TextField label="The backup’s master password" value={otherPassword} onChangeText={setOtherPassword} secret onSubmitEditing={replace} />
          {message && (
            <Text accessibilityLiveRegion="polite" className={`font-body text-label ${message.error ? 'text-danger' : 'text-foreground'}`}>
              {message.text}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Replace this vault"
            aria-disabled={!otherPassword || !!working}
            disabled={!otherPassword || !!working}
            onPress={replace}
            className={`min-h-14 items-center justify-center rounded-full border border-danger bg-danger-soft ${!otherPassword || working ? 'opacity-50' : ''}`}
          >
            <Text className="font-heading text-button text-danger">{working === 'replace' ? 'Replacing…' : 'Replace this vault'}</Text>
          </Pressable>
          <Button
            title="Keep this vault"
            variant="link"
            onPress={() => {
              setOtherVault(undefined);
              setOtherPassword('');
              setMessage(undefined);
            }}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen layout="top">
      <View className="gap-6">
        <PageHeader title="Backup and restore" />

        <SettingsSection title="Last backup">
          <SettingsRow
            label={lastBackup ? new Date(lastBackup.at).toLocaleDateString() : 'Never'}
            detail={lastBackup ? `${lastBackup.entries} ${lastBackup.entries === 1 ? 'entry' : 'entries'}` : undefined}
          />
        </SettingsSection>

        {newerBackup ? (
          <View className="gap-4">
            <Text className="font-body text-body text-foreground">
              That backup was made after the master password was changed on another phone. Enter that newer password once to use it here too.
            </Text>
            <TextField label="Newer master password" value={backupPassword} onChangeText={setBackupPassword} secret onSubmitEditing={switchPassword} />
            <Button title="Use this password" onPress={switchPassword} loading={working === 'password'} disabled={!backupPassword} />
          </View>
        ) : asking ? (
          <View className="gap-4">
            <Text className="font-body text-body text-foreground">
              Enter your master password to {asking === 'export' ? 'export a backup' : 'update from a backup'}.
            </Text>
            <TextField
              label="Master password"
              value={password}
              onChangeText={setPassword}
              secret
              autoComplete="current-password"
              onSubmitEditing={confirmWithPassword}
            />
            <Button title="Continue" onPress={confirmWithPassword} loading={!!working} disabled={!password} />
            <Button title="Cancel" variant="link" onPress={() => setAsking(undefined)} />
          </View>
        ) : (
          <View className="gap-3">
            <Button title="Export backup" onPress={() => start('export')} loading={working === 'export'} disabled={!!working} />
            <Text className="px-1.5 font-body text-label text-muted">
              One encrypted file, saved where you choose: Google Drive, Downloads or a USB stick. It opens only with your master password or recovery key.
            </Text>
            <Button title="Update from backup" variant="secondary" onPress={() => start('update')} loading={working === 'update'} disabled={!!working} />
            <Text className="px-1.5 font-body text-label text-muted">
              Brings in changes from your other phone’s backup. The newer edit wins; older passwords are kept in history.
            </Text>
          </View>
        )}

        {message && (
          <Text accessibilityLiveRegion="polite" className={`font-body text-label ${message.error ? 'text-danger' : 'text-foreground'}`}>
            {message.text}
          </Text>
        )}
      </View>
    </Screen>
  );
}
