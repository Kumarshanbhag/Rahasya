import { Button, Screen, StrengthMeter, TextField } from '@rahasya/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { checkMasterPassword } from '@/features/onboarding/master-password';
import { useSession } from '@/features/session';
import { PageHeader } from './page-header';

type Errors = { current?: string; next?: string; confirm?: string; form?: string };

/**
 * Changing the master password while the vault is open. The new password follows the same rules as at setup; only
 * the vault key is locked again under it, so no entry is re-encrypted. New backups use the new password; another
 * phone with this vault asks for it once, the next time it updates from one of those backups.
 */
export function ChangePasswordScreen() {
  const changeMasterPassword = useSession((s) => s.changeMasterPassword);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState(false);
  const strength = checkMasterPassword(next);

  async function submit() {
    const found: Errors = {
      current: current ? undefined : 'Enter your current master password',
      next: strength.problem ?? (next === current ? 'Choose a password different from your current one' : undefined),
      confirm: confirm === next ? undefined : "The passwords don't match",
    };
    setErrors(found);
    if (found.current || found.next || found.confirm) return;
    setWorking(true);
    try {
      await changeMasterPassword(current, next);
      setDone(true);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    } finally {
      setWorking(false);
    }
  }

  if (done) {
    return (
      <Screen>
        <View className="gap-4">
          <Text accessibilityRole="header" className="font-heading text-page text-foreground">
            Master password changed
          </Text>
          <Text className="font-body text-body text-muted">
            Use your new master password from now on. Backups you make from now on open with it; older backups still open with the old one.
          </Text>
          <Button title="Done" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen layout="top">
      <View className="gap-6">
        <PageHeader title="Change master password" />
        <Text className="font-body text-body text-muted">
          Your entries stay as they are. Only the key that opens your vault is locked again under the new password.
        </Text>

        <TextField label="Current master password" value={current} onChangeText={setCurrent} error={errors.current} secret autoComplete="current-password" />
        <View className="gap-3">
          <TextField
            label="New master password"
            value={next}
            onChangeText={setNext}
            error={errors.next}
            secret
            autoComplete="new-password"
            textContentType="newPassword"
          />
          {next.length > 0 && <StrengthMeter score={strength.score} />}
        </View>
        <TextField label="Confirm new master password" value={confirm} onChangeText={setConfirm} error={errors.confirm} secret autoComplete="new-password" />

        <View className="rounded-card border border-warning bg-soft p-4">
          <Text className="font-body text-label text-foreground">No one can reset your master password, not even Rahasya. Choose one you will remember.</Text>
        </View>

        {errors.form && (
          <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
            {errors.form}
          </Text>
        )}

        <View className="gap-3">
          <Button
            title="Change master password"
            onPress={submit}
            loading={working}
            accessibilityHint="Derives your new keys on this device, which takes a moment"
          />
          {working && <Text className="text-center font-body text-label text-muted">Creating your new keys on this device…</Text>}
        </View>
      </View>
    </Screen>
  );
}
