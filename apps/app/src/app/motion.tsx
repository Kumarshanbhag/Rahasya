import {
  OrbStage,
  type OrbPhase,
  Reseal,
  resetPlays,
  Seal,
  setReducedMotionOverride,
  showCopied,
  showToast,
  Splash,
  spreadTheme,
  SyncIndicator,
  VaultIris,
} from '@rahasya/motion';
import { themes } from '@rahasya/tokens';
import { avatarColour, Button, EntryRow, GlassOrb, Icon, KeyholeMark, Screen, SecretField, SegmentedControl, useTheme } from '@rahasya/ui';
import { Redirect } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Text, View } from 'react-native';
import { GenerateButton } from '@/features/vault/generate-button';

type Demo = { code: string; name: string };
const DEMOS: Demo[] = [
  { code: 'SP14', name: 'Splash' },
  { code: 'M1', name: 'Unlock' },
  { code: 'M2o', name: 'Wrong master password' },
  { code: 'M7', name: 'Lock' },
  { code: 'M3', name: 'Copy' },
  { code: 'M4', name: 'Reveal' },
  { code: 'M5a', name: 'Open entry' },
  { code: 'A11', name: 'Add entry' },
  { code: 'U4', name: 'Update entry' },
  { code: 'M6', name: 'Delete' },
  { code: 'M9', name: 'Regenerate' },
  { code: 'M8', name: 'Theme switch' },
  { code: 'M10', name: 'Sync' },
];

function Card({ name }: { name: string }) {
  return (
    <View className="min-h-[72px] flex-row items-center gap-3 rounded-card border border-surface-edge bg-surface px-3.5">
      <View className={`size-11 items-center justify-center rounded-row ${avatarColour(name)}`}>
        <Text className="font-heading text-title text-white">{name[0]}</Text>
      </View>
      <Text className="font-heading text-body text-foreground">{name}</Text>
    </View>
  );
}

/**
 * Development only: plays every animation on demand, to compare with the reference motion library. Each play
 * counts towards the quicker version after three; "Reset plays" starts the count again.
 */
export default function MotionBench() {
  const { color } = useTheme();
  const [reduced, setReduced] = useState<'system' | 'on' | 'off'>('system');
  const [stage, setStage] = useState<{ code: string; key: number }>();
  const [orbPhase, setOrbPhase] = useState<OrbPhase>('idle');
  const [sync, setSync] = useState<'idle' | 'syncing' | 'done'>('idle');
  const [leaving, setLeaving] = useState(false);
  if (!__DEV__) return <Redirect href="/" />;

  const close = () => setStage(undefined);
  function play(code: string) {
    setStage({ code, key: Date.now() });
    setLeaving(false);
    if (code === 'M1') setOrbPhase('working');
    if (code === 'M2o') {
      setOrbPhase('working');
      setTimeout(() => setOrbPhase('failure'), 700);
    }
    if (code === 'M7') setOrbPhase('idle');
    if (code === 'M3') showCopied();
    if (code === 'M6') {
      setLeaving(true);
      showToast('Moved Netflix to Trash', { durationMs: 5000, action: { label: 'Undo', onPress: () => setLeaving(false) } });
    }
    if (code === 'M8') spreadTheme({ x: 60, y: 200 }, themes.holographic.color.background, () => undefined);
    if (code === 'M10') {
      setSync('syncing');
      setTimeout(() => setSync('done'), 1200);
    }
  }

  let shown: ReactNode = null;
  if (stage) {
    const { code, key } = stage;
    if (code === 'SP14')
      shown = <Splash key={key} first background={color.background} colors={color.accentGradient} keyhole={<KeyholeMark />} onDone={close} />;
    if (code === 'A11')
      shown = (
        <Seal
          key={key}
          name="Netflix"
          fields={['Name', 'Username', 'Password', 'Website']}
          orb={<GlassOrb />}
          card={<Card name="Netflix" />}
          colors={color.accentGradient}
          background={color.background}
          onDone={close}
        />
      );
    if (code === 'U4')
      shown = (
        <Reseal
          key={key}
          name="Netflix"
          version={4}
          changes={[
            { label: 'Username', change: 'same' },
            { label: 'Password', change: 'edited' },
            { label: 'PIN', change: 'new' },
            { label: 'Notes', change: 'removed' },
          ]}
          orb={<GlassOrb />}
          card={<Card name="Netflix" />}
          colors={color.accentGradient}
          background={color.background}
          onDone={close}
        />
      );
    if (code === 'M1' || code === 'M7')
      shown = (
        <VaultIris
          key={key}
          arriveFrom={code === 'M1' ? { x: 200, y: 260 } : undefined}
          closing={code === 'M7'}
          onClosed={() => setOrbPhase('locked')}
          orb={<GlassOrb />}
          colors={color.accentGradient}
        >
          <View className="flex-1 items-center justify-center bg-surface">
            <Text className="font-heading text-title text-foreground">The vault</Text>
          </View>
        </VaultIris>
      );
  }

  return (
    <View className="flex-1">
      <Screen layout="top">
        <View className="gap-5">
          <Text accessibilityRole="header" className="font-heading text-page text-foreground">
            Motion bench
          </Text>
          <SegmentedControl
            label="Reduced motion"
            options={[
              { value: 'system', label: 'System' },
              { value: 'off', label: 'Full motion' },
              { value: 'on', label: 'Reduced' },
            ]}
            value={reduced}
            onChange={(v) => {
              setReduced(v);
              setReducedMotionOverride(v === 'system' ? null : v === 'on');
            }}
          />
          <Button title="Reset plays (full length again)" variant="link" onPress={resetPlays} />

          <View className="items-center gap-4 rounded-card border border-surface-edge bg-surface p-5">
            <OrbStage phase={orbPhase} orb={<GlassOrb />} colors={color.accentGradient} failureColor={color.danger} onFailureDone={() => setOrbPhase('idle')} />
            <SyncIndicator
              state={sync}
              orb={<GlassOrb size={40} />}
              check={<Icon name="check" color={color.success} size={22} />}
              colors={color.accentGradient}
              onHidden={() => setSync('idle')}
            />
            <View className="w-full gap-3">
              <SecretField label="Password (M4: show, then wait 20 s)" value="Qv7#mR2!tL9x" onCopy={() => showCopied()} />
              <EntryRow name="Netflix" subtitle="priya@example.com" leaving={leaving} onPress={() => undefined} onCopy={() => showCopied()} />
              <View className="flex-row justify-end">
                <GenerateButton label="Password" onPress={() => undefined} />
              </View>
            </View>
          </View>

          {DEMOS.map((d) => (
            <View key={d.code} className="flex-row items-center justify-between gap-3">
              <Text className="flex-1 font-body text-body text-foreground">
                <Text className="font-mono text-label text-muted">{d.code}</Text> {d.name}
              </Text>
              <View className="w-28">
                <Button title="Play" variant="secondary" onPress={() => play(d.code)} />
              </View>
            </View>
          ))}
          <Text className="font-body text-label text-muted">M4, M5a and M9 play from the controls above (show the password, tap the row, Generate).</Text>
        </View>
      </Screen>
      {shown}
    </View>
  );
}
