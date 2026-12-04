import { EVENT, track } from '@rahasya/analytics';
import { spreadTheme } from '@rahasya/motion';
import { type NightThemeId, type ThemeMode, themeFor, vaultThemes } from '@rahasya/tokens';
import { Button, Screen, SegmentedControl, SettingsRow, SettingsSection, ThemeSwatch } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, Text, useColorScheme, View } from 'react-native';
import { useSession } from '@/features/session';
import { type BackgroundLock, lockVault, useAutoLockSetting } from '@/features/session/auto-lock';
import { useThemeChoice } from '@/theme/theme-choice';
import { useChosenTheme } from '@/theme/use-theme';
import { PageHeader } from './page-header';

// TODO(spec): the setting allows 1 to 60 minutes; these are the steps offered in between.
const LOCK_AFTER = [1, 5, 15, 30, 60].map((m) => ({ value: String(m), label: `${m} min` }));

const WHEN_LEAVING = [
  { value: 'immediately', label: 'At once' },
  { value: 'grace', label: 'After 30 s' },
] as const satisfies readonly { value: BackgroundLock; label: string }[];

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
 * Settings: the theme; security (fingerprint unlock, the master password, the recovery key); auto-lock; backups;
 * and locking the vault now.
 */
export function SettingsScreen() {
  const lockAfter = useAutoLockSetting((s) => s.minutes);
  const setLockAfter = useAutoLockSetting((s) => s.setMinutes);
  const whenLeaving = useAutoLockSetting((s) => s.background);
  const setWhenLeaving = useAutoLockSetting((s) => s.setBackground);
  const fingerprint = useSession((s) => s.fingerprint);
  const fingerprintAvailable = useSession((s) => s.fingerprintAvailable);
  const setFingerprint = useSession((s) => s.setFingerprint);
  const hasRecoveryKey = useSession((s) => s.hasRecoveryKey);
  const lastBackup = useSession((s) => s.lastBackup);
  const mode = useThemeChoice((s) => s.mode);
  const setMode = useThemeChoice((s) => s.setMode);
  const setNightTheme = useThemeChoice((s) => s.setNightTheme);
  const onScreen = useChosenTheme();
  const [canFingerprint, setCanFingerprint] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    fingerprintAvailable()
      .then(setCanFingerprint)
      .catch(() => setCanFingerprint(false));
  }, [fingerprintAvailable]);

  const systemScheme = useColorScheme();
  const nightTheme = useThemeChoice((s) => s.nightTheme);
  const modeControl = useRef<View>(null);

  // A change of theme spreads in a circle from where it was chosen; a change that keeps the same look just applies.
  function switchTo(next: { mode: ThemeMode; nightTheme: NightThemeId }, origin: { x: number; y: number }) {
    const apply = () => {
      setNightTheme(next.nightTheme);
      setMode(next.mode);
    };
    track(EVENT.THEME_CHANGED, { theme: next.nightTheme, mode: next.mode });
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

  async function toggleFingerprint() {
    setError(undefined);
    try {
      await setFingerprint(fingerprint === 'off');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const fingerprintDetail = fingerprint === 'off' ? 'Off' : fingerprint === 'ready' ? 'On' : 'On, needs your master password next';

  return (
    <Screen layout="top">
      <View className="gap-6">
        <PageHeader title="Settings" />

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

        <SettingsSection title="Security">
          {(canFingerprint || fingerprint !== 'off') && <SettingsRow label="Fingerprint unlock" detail={fingerprintDetail} onPress={toggleFingerprint} />}
          <SettingsRow label="Change master password" onPress={() => router.push('/settings/master-password')} />
          <SettingsRow label="Recovery key" detail={hasRecoveryKey ? 'Made' : 'None'} onPress={() => router.push('/settings/recovery-key')} />
        </SettingsSection>
        {error && (
          <Text accessibilityLiveRegion="polite" className="px-1.5 font-body text-label text-danger">
            {error}
          </Text>
        )}

        <View className="gap-3">
          <Text accessibilityRole="header" className="px-1.5 font-heading text-label text-muted">
            Auto-lock
          </Text>
          <SegmentedControl label="Lock after" options={LOCK_AFTER} value={String(lockAfter)} onChange={(m) => setLockAfter(Number(m))} />
          <SegmentedControl label="When you leave the app" options={WHEN_LEAVING} value={whenLeaving} onChange={setWhenLeaving} />
          <Text className="px-1.5 font-body text-label text-muted">Locks after this long untouched, and when you leave the app or the screen turns off.</Text>
        </View>

        <SettingsSection title="Backup">
          <SettingsRow
            label="Backup and restore"
            detail={lastBackup ? `Last ${new Date(lastBackup.at).toLocaleDateString()}` : 'Never backed up'}
            onPress={() => router.push('/settings/backup')}
          />
        </SettingsSection>

        <Button title="Lock now" variant="secondary" onPress={lockVault} />
      </View>
    </Screen>
  );
}
