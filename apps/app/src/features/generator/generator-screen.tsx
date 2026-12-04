import { GENERATOR, MOTION } from '@rahasya/config';
import { generatePassphrase, generatePassword, type PassphraseOptions, type PasswordOptions } from '@rahasya/crypto';
import { CipherText, leave } from '@rahasya/motion';
import { Button, Icon, Screen, SegmentedControl, StrengthMeter, useTheme } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Switch, Text, View } from 'react-native';
import { GenerateButton, Redraw } from '@/features/vault/generate-button';
import { copySecret } from '@/lib/clipboard';
import { crackTimeOf, strengthOf } from '@/lib/password-strength';
import { type GeneratorMode, useGeneratorChoice } from './generator-choice';
import { LengthSlider } from './length-slider';

type Kind = 'upper' | 'lower' | 'digits' | 'symbols';

const KINDS: [Kind, string][] = [
  ['upper', 'Upper case'],
  ['lower', 'Lower case'],
  ['digits', 'Digits'],
  ['symbols', 'Symbols'],
];
const MODES = [
  { value: 'password', label: 'Password' },
  { value: 'passphrase', label: 'Passphrase' },
] as const satisfies readonly { value: GeneratorMode; label: string }[];
const WORD_COUNTS = Array.from({ length: GENERATOR.maxWords - GENERATOR.minWords + 1 }, (_, i) => {
  const n = String(GENERATOR.minWords + i);
  return { value: n, label: n };
});

const make = (m: GeneratorMode, o: PasswordOptions, p: PassphraseOptions) => (m === 'password' ? generatePassword(o) : generatePassphrase(p));

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

function Toggle({ label, value, disabled, onChange }: { label: string; value: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const { color } = useTheme();
  return (
    <View className="min-h-12 flex-row items-center justify-between">
      <Text className="font-body text-body text-foreground">{label}</Text>
      <Switch
        accessible
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: color.accent, false: color.soft }}
        thumbColor={color.onAccent}
        // The web colours the knob of a switched-on toggle separately, teal unless told otherwise.
        {...(Platform.OS === 'web' && { activeThumbColor: color.onAccent })}
      />
    </View>
  );
}

/**
 * Making a strong password on this device: shown large, with its strength and how long guessing it would take.
 * Refresh makes another. A password has an adjustable length and kinds of character; a passphrase is a few random
 * words, easier to read and remember, with a number or special character added if a site asks for one. Copy it,
 * or take it into a new login.
 * TODO(spec): "Use password" has no destination in the spec; it opens a new login with the password filled in.
 */
export function GeneratorScreen() {
  const { color } = useTheme();
  // The settings are remembered on this phone; the password itself is made fresh each time.
  const { mode, password: options, passphrase: phrase, set } = useGeneratorChoice();
  const [password, setPassword] = useState(() => make(mode, options, phrase));
  // Opened before the saved settings were read: make it again from them once they are.
  useEffect(() => useGeneratorChoice.persist.onFinishHydration((saved) => setPassword(make(saved.mode, saved.password, saved.passphrase))), []);
  // Refresh scrambles the password and locks it left to right; once settled, digits and symbols take the accent.
  const [plays, setPlays] = useState(0);
  const [settled, setSettled] = useState(true);

  function change(next: Partial<PasswordOptions>) {
    const merged = { ...options, ...next };
    set({ password: merged });
    setPassword(generatePassword(merged));
  }

  function changePhrase(next: Partial<PassphraseOptions>) {
    const merged = { ...phrase, ...next };
    set({ passphrase: merged });
    setPassword(generatePassphrase(merged));
  }

  function switchMode(next: GeneratorMode) {
    set({ mode: next });
    setPassword(make(next, options, phrase));
  }

  function refresh() {
    setPassword(make(mode, options, phrase));
    setSettled(false);
    setPlays((p) => p + 1);
  }

  const kindsOn = KINDS.filter(([kind]) => options[kind]).length;

  return (
    <Screen layout="top">
      <View className="gap-6">
        <View className="flex-row items-center gap-3">
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} className="size-11 items-center justify-center rounded-full bg-soft">
            <Icon name="back" color={color.accent} />
          </Pressable>
          <Text accessibilityRole="header" className="font-heading text-title text-foreground">
            Generator
          </Text>
        </View>

        <SegmentedControl label="Kind" options={MODES} value={mode} onChange={switchMode} />

        <View className="min-h-28 justify-center rounded-card border border-surface-edge bg-surface px-5 py-6">
          {settled ? (
            <Text accessibilityLabel="Generated password" className="text-center font-mono text-title text-foreground">
              {[...password].map((ch, i) => (
                <Text key={i} className={/[A-Za-z]/.test(ch) ? undefined : 'text-accent'}>
                  {ch}
                </Text>
              ))}
            </Text>
          ) : (
            <CipherText
              accessibilityLabel="Generated password"
              text={password}
              mode="decrypt"
              playKey={plays}
              stepMs={MOTION.cipher.regenerateStepMs}
              onDone={() => setSettled(true)}
              className="text-center font-mono text-title text-foreground"
            />
          )}
        </View>

        <View className="flex-row items-center gap-5">
          <Redraw playKey={plays}>
            <StrengthMeter score={strengthOf(password)} variant="ring" />
          </Redraw>
          <View className="flex-1 gap-3">
            <Text className="font-body text-body text-muted">{crackTimeOf(password)} to crack</Text>
            <GenerateButton label="password" onPress={refresh} />
          </View>
        </View>

        {mode === 'password' ? (
          <>
            <View className="gap-1">
              <View className="flex-row items-center justify-between">
                <Text className="font-body text-body text-foreground">Length</Text>
                <Text className="font-heading text-label text-accent">{options.length} characters</Text>
              </View>
              <LengthSlider value={options.length} onChange={(length) => change({ length })} />
            </View>

            <View>
              {KINDS.map(([kind, label]) => (
                // The last kind left on can't be switched off: a password needs some characters to draw from.
                <Toggle key={kind} label={label} value={options[kind]} disabled={options[kind] && kindsOn === 1} onChange={(on) => change({ [kind]: on })} />
              ))}
              <Toggle label="Avoid look-alikes" value={options.avoidLookalikes} onChange={(avoidLookalikes) => change({ avoidLookalikes })} />
            </View>
          </>
        ) : (
          <>
            <View className="gap-2">
              <Text className="font-body text-body text-foreground">Number of words</Text>
              <SegmentedControl
                label="Number of words"
                options={WORD_COUNTS}
                value={String(phrase.words)}
                onChange={(n) => changePhrase({ words: Number(n) })}
              />
            </View>
            <View>
              <Toggle label="Add a number" value={phrase.digit} onChange={(digit) => changePhrase({ digit })} />
              <Toggle label="Add a special character" value={phrase.symbol} onChange={(symbol) => changePhrase({ symbol })} />
            </View>
          </>
        )}

        <View className="gap-3">
          <Button title="Copy" variant="secondary" onPress={() => copySecret(password)} />
          <Button
            title="Use password"
            onPress={() => {
              leave('generated', { password });
              router.push('/entry/new');
            }}
          />
        </View>
      </View>
    </Screen>
  );
}
