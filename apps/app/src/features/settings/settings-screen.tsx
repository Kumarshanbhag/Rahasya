import type { DeviceInfo } from '@rahasya/api-client';
import { spreadTheme } from '@rahasya/motion';
import { type NightThemeId, type ThemeMode, themeFor, vaultThemes } from '@rahasya/tokens';
import { Button, Screen, SegmentedControl, SettingsRow, SettingsSection, ThemeSwatch } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, Text, useColorScheme, View } from 'react-native';
import { useSession } from '@/features/session';
import { useAutoLockSetting } from '@/features/session/auto-lock';
import { api } from '@/lib/api';
import { deviceInfo } from '@/lib/device-info';
import { useThemeChoice } from '@/theme/theme-choice';
import { useChosenTheme } from '@/theme/use-theme';
import { EmergencyRecovery } from './emergency-recovery';
import { PageHeader } from './page-header';

// TODO(spec): the setting allows 1 to 60 minutes; these are the steps offered in between.
const LOCK_AFTER = [1, 5, 15, 30, 60].map((m) => ({ value: String(m), label: `${m} min` }));

const MODES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Auto' },
] as const satisfies readonly { value: ThemeMode; label: string }[];

const MODE_HINT: Record<ThemeMode, string> = {
  light: 'Always Daylight.',
  dark: 'Always your night theme.',
  auto: 'Follows your device: Daylight in light mode, your night theme in dark mode.',
};

/**
 * Settings: who is signed in, the theme, the devices signed in to this account (a lost one can be signed out from
 * here), two-step sign-in, changing the master password, and signing out of this device.
 */
export function SettingsScreen() {
  const lockAfter = useAutoLockSetting((s) => s.minutes);
  const setLockAfter = useAutoLockSetting((s) => s.setMinutes);
  const email = useSession((s) => s.email);
  const signOut = useSession((s) => s.signOut);
  const authorized = useSession((s) => s.authorized);
  const mode = useThemeChoice((s) => s.mode);
  const setMode = useThemeChoice((s) => s.setMode);
  const setNightTheme = useThemeChoice((s) => s.setNightTheme);
  const onScreen = useChosenTheme();

  const [devices, setDevices] = useState<DeviceInfo[]>();
  const [devicesError, setDevicesError] = useState<string>();

  useEffect(() => {
    authorized((token) => api.listDevices(token))
      .then(setDevices)
      .catch((e: Error) => setDevicesError(e.message));
  }, [authorized]);

  const systemScheme = useColorScheme();
  const nightTheme = useThemeChoice((s) => s.nightTheme);
  const modeControl = useRef<View>(null);

  // A change of theme spreads in a circle from where it was chosen; a change that keeps the same look just applies.
  function switchTo(next: { mode: ThemeMode; nightTheme: NightThemeId }, origin: { x: number; y: number }) {
    const apply = () => {
      setNightTheme(next.nightTheme);
      setMode(next.mode);
    };
    const target = themeFor({ ...next, systemScheme });
    if (target.id === onScreen.id) return apply();
    spreadTheme(origin, target.color.background, apply);
  }

  // Daylight is the light theme; choosing a night theme means Dark, so the choice shows at once.
  function chooseTheme(id: string, e: GestureResponderEvent) {
    const origin = { x: e?.nativeEvent?.pageX ?? 0, y: e?.nativeEvent?.pageY ?? 0 };
    if (id === 'daylight') return switchTo({ mode: 'light', nightTheme }, origin);
    switchTo({ mode: 'dark', nightTheme: id as NightThemeId }, origin);
  }

  // Spreads from the middle of the Light / Dark / Auto control; if it can't be measured, from the top corner.
  function chooseMode(next: ThemeMode) {
    let started = false;
    const start = (origin: { x: number; y: number }) => {
      if (started) return;
      started = true;
      switchTo({ mode: next, nightTheme }, origin);
    };
    modeControl.current?.measureInWindow((x, y, w, h) => start({ x: x + w / 2, y: y + h / 2 }));
    setTimeout(() => start({ x: 0, y: 0 }), 50);
  }

  async function signOutDevice(id: string) {
    setDevicesError(undefined);
    try {
      await authorized((token) => api.signOutDevice(token, id));
      setDevices((list) => list?.filter((d) => d.id !== id));
    } catch (e) {
      setDevicesError((e as Error).message);
    }
  }

  async function signOutHere() {
    await signOut();
    router.replace('/welcome');
  }

  return (
    <Screen layout="top">
      <View className="gap-6">
        <PageHeader title="Settings" />

        <SettingsSection title="Profile">
          <SettingsRow label="Email">
            <Text className="font-body text-label text-muted">{email}</Text>
          </SettingsRow>
          <SettingsRow label="Signed in on">
            <Text className="font-body text-label text-muted">{deviceInfo.name}</Text>
          </SettingsRow>
        </SettingsSection>

        <View className="gap-3">
          <Text accessibilityRole="header" className="px-1.5 font-heading text-label text-muted">
            Theme
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Theme" className="flex-row gap-3">
            {vaultThemes.map((theme) => (
              <ThemeSwatch key={theme.id} theme={theme} selected={onScreen.id === theme.id} onPress={(e) => chooseTheme(theme.id, e)} />
            ))}
          </View>
          <View ref={modeControl}>
            <SegmentedControl label="Appearance" options={MODES} value={mode} onChange={chooseMode} />
          </View>
          <Text className="px-1.5 font-body text-label text-muted">{MODE_HINT[mode]}</Text>
        </View>

        <View className="gap-3">
          <Text accessibilityRole="header" className="px-1.5 font-heading text-label text-muted">
            Auto-lock
          </Text>
          <SegmentedControl label="Lock after" options={LOCK_AFTER} value={String(lockAfter)} onChange={(m) => setLockAfter(Number(m))} />
          <Text className="px-1.5 font-body text-label text-muted">Locks after this long untouched, and at once when the app goes to the background.</Text>
        </View>

        <EmergencyRecovery />

        <SettingsSection title="Devices">
          {devices === undefined && !devicesError && <SettingsRow label="Loading devices…" />}
          {devices?.map((d) => (
            <SettingsRow key={d.id} label={d.name} detail={d.current ? 'This device' : undefined}>
              <Text className="font-body text-caption text-muted">Last active {new Date(d.lastSeenAt).toLocaleDateString()}</Text>
              {!d.current && (
                <Pressable accessibilityRole="button" accessibilityLabel={`Sign out ${d.name}`} onPress={() => signOutDevice(d.id)} className="self-start py-1">
                  <Text className="font-heading text-label text-danger">Sign out</Text>
                </Pressable>
              )}
            </SettingsRow>
          ))}
        </SettingsSection>
        {devicesError && (
          <Text accessibilityLiveRegion="polite" className="px-1.5 font-body text-label text-danger">
            {devicesError}
          </Text>
        )}

        <SettingsSection title="Account">
          <SettingsRow label="Two-step sign-in" onPress={() => router.push('/settings/two-step')} />
          <SettingsRow label="Change master password" onPress={() => router.push('/settings/master-password')} />
        </SettingsSection>

        <Button title="Sign out of this device" variant="secondary" onPress={signOutHere} />
      </View>
    </Screen>
  );
}
