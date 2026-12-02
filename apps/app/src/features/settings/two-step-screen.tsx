import { ApiError } from '@rahasya/api-client';
import { Button, Icon, Screen, TextField, useTheme } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useSession } from '@/features/session';
import { api } from '@/lib/api';
import { copySecret } from '@/lib/clipboard';
import { PageHeader } from './page-header';

type State = { step: 'loading' } | { step: 'setup'; secret: string; otpauthUrl: string } | { step: 'on' } | { step: 'error'; message: string };

const CODE = /^\d{6}$/;

/**
 * Turning on two-step sign-in: the server makes a secret, the person adds it to an authenticator app (by link or by
 * typing the key), then confirms with one code. From then on every sign-in on a new device needs a fresh code.
 */
export function TwoStepScreen() {
  const authorized = useSession((s) => s.authorized);
  const { color } = useTheme();
  const [state, setState] = useState<State>({ step: 'loading' });
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    authorized((token) => api.setupTwoFactor(token))
      .then(({ secret, otpauthUrl }) => setState({ step: 'setup', secret, otpauthUrl }))
      .catch((e: Error) => setState(e instanceof ApiError && e.status === 409 ? { step: 'on' } : { step: 'error', message: e.message }));
  }, [authorized]);

  async function turnOn() {
    if (!CODE.test(code)) return setError('Enter the 6-digit code from your app');
    setError(undefined);
    setWorking(true);
    try {
      await authorized((token) => api.verifyTwoFactor(token, code));
      setState({ step: 'on' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }

  if (state.step === 'on') {
    return (
      <Screen>
        <View className="gap-4">
          <Text accessibilityRole="header" className="font-heading text-page text-foreground">
            Two-step sign-in is on
          </Text>
          <Text className="font-body text-body text-muted">Signing in on a new device will ask for the code from your authenticator app.</Text>
          <Button title="Done" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen layout="top">
      <View className="gap-6">
        <PageHeader title="Two-step sign-in" />
        <Text className="font-body text-body text-muted">
          Adds a second check when you sign in on a new device: a 6-digit code from an authenticator app such as Google Authenticator or 1Password.
        </Text>

        {state.step === 'loading' && <Text className="font-body text-body text-muted">Preparing your setup key…</Text>}
        {state.step === 'error' && (
          <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
            {state.message}
          </Text>
        )}

        {state.step === 'setup' && (
          <>
            <View className="gap-3 rounded-card border border-surface-edge bg-surface p-5">
              <Text className="font-heading text-body text-foreground">1. Add Rahasya to your authenticator app</Text>
              <Text className="font-body text-label text-muted">Open the link on this device, or type the setup key into the app.</Text>
              <View className="flex-row items-center gap-3">
                <Text selectable className="flex-1 font-mono text-body text-foreground">
                  {state.secret.match(/.{1,4}/g)!.join(' ')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Copy setup key"
                  onPress={() => copySecret(state.secret)}
                  className="size-11 items-center justify-center rounded-full bg-soft"
                >
                  <Icon name="copy" color={color.accent} size={18} />
                </Pressable>
              </View>
              <Button title="Open in authenticator app" variant="link" onPress={() => Linking.openURL(state.otpauthUrl)} />
            </View>

            <View className="gap-3">
              <Text className="font-heading text-body text-foreground">2. Enter the code the app shows</Text>
              <TextField
                label="6-digit code"
                value={code}
                onChangeText={setCode}
                error={error}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                maxLength={6}
              />
            </View>
            <Button title="Turn on" onPress={turnOn} loading={working} />
          </>
        )}
      </View>
    </Screen>
  );
}
