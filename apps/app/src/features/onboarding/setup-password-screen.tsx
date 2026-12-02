import { Button, Screen, StrengthMeter, TextField } from '@rahasya/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useSession } from '@/features/session';
import { checkMasterPassword } from './master-password';

/**
 * Setting up a new vault: a master password, checked for length and strength as it is typed, and a confirmation.
 * The keys are made on this phone, which takes a moment; nothing is sent anywhere. The recovery key comes next.
 */
export function SetupPasswordScreen() {
  const setUp = useSession((s) => s.setUp);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string; form?: string }>({});
  const [working, setWorking] = useState(false);
  const strength = checkMasterPassword(password);

  async function submit() {
    const found = { password: strength.problem, confirm: confirm === password ? undefined : "The passwords don't match" };
    setErrors(found);
    if (found.password || found.confirm) return;
    setWorking(true);
    try {
      await setUp(password);
      router.replace('/setup/recovery-key');
    } catch (e) {
      setErrors({ form: (e as Error).message });
      setWorking(false);
    }
  }

  return (
    <Screen>
      <View className="gap-6">
        <View className="gap-2">
          <Text accessibilityRole="header" className="font-heading text-page text-foreground">
            Create your master password
          </Text>
          <Text className="font-body text-body text-muted">
            It opens your vault and every backup of it. Use at least 12 characters; a few random words work well.
          </Text>
        </View>

        <View className="gap-3">
          <TextField
            label="Master password"
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secret
            autoComplete="new-password"
            textContentType="newPassword"
          />
          {password.length > 0 && <StrengthMeter score={strength.score} />}
        </View>
        <TextField label="Confirm master password" value={confirm} onChangeText={setConfirm} error={errors.confirm} secret autoComplete="new-password" />

        <View className="rounded-card border border-warning bg-soft p-4">
          <Text className="font-body text-label text-foreground">
            No one can reset your master password, not even Rahasya. If you forget it, only the recovery key you can make next will open your backups.
          </Text>
        </View>

        {errors.form && (
          <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
            {errors.form}
          </Text>
        )}

        <View className="gap-3">
          <Button title="Create vault" onPress={submit} loading={working} accessibilityHint="Makes your keys on this phone, which takes a moment" />
          {working && <Text className="text-center font-body text-label text-muted">Making your keys on this phone…</Text>}
        </View>
      </View>
    </Screen>
  );
}
