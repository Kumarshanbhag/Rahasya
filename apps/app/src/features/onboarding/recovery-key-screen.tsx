import { Button, Screen, TextField } from '@rahasya/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { PageHeader } from '@/features/settings/page-header';
import { useSession } from '@/features/session';

type Step = 'offer' | 'show' | 'check';

/** Two different group positions to type back, so a key copied wrongly is caught now rather than on a lost phone. */
function pickTwo(count: number): [number, number] {
  const first = Math.floor(Math.random() * count);
  const second = (first + 1 + Math.floor(Math.random() * (count - 1))) % count;
  return first < second ? [first, second] : [second, first];
}

const normalise = (group: string) => group.trim().toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');

/**
 * The optional recovery key: made once, shown once, written down by hand, then checked by typing two of its groups
 * back. It opens backups if the master password is forgotten, and it is never kept on the phone. During setup it
 * can be skipped; from Settings it replaces the earlier one, which still opens backups made before.
 */
export function RecoveryKeyScreen({ during }: { during: 'setup' | 'settings' }) {
  const makeRecoveryKey = useSession((s) => s.makeRecoveryKey);
  const hadKey = useSession((s) => s.hasRecoveryKey);
  const [step, setStep] = useState<Step>('offer');
  const [groups, setGroups] = useState<string[]>([]);
  const [asked, setAsked] = useState<[number, number]>([0, 1]);
  const [typed, setTyped] = useState(['', '']);
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

  const finish = () => (during === 'setup' ? router.replace('/setup/fingerprint') : router.back());

  async function create() {
    setWorking(true);
    setError(undefined);
    try {
      const text = await makeRecoveryKey();
      const parts = text.split('-');
      setGroups(parts);
      setAsked(pickTwo(parts.length));
      setStep('show');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }

  function check() {
    const right = asked.every((at, i) => normalise(typed[i]!) === groups[at]);
    if (!right) return setError('That doesn’t match what was shown. Check what you wrote down.');
    setGroups([]); // off the screen and out of memory as soon as it's confirmed
    finish();
  }

  const header =
    during === 'settings' ? (
      <PageHeader title="Recovery key" />
    ) : (
      <Text accessibilityRole="header" className="font-heading text-page text-foreground">
        Recovery key
      </Text>
    );

  if (step === 'show') {
    return (
      <Screen layout="top">
        <View className="gap-6">
          {header}
          <Text className="font-body text-body text-muted">
            Write this down on paper and keep it somewhere safe. It won’t be shown again, and screenshots are blocked.
          </Text>
          <View
            accessibilityLabel={`Recovery key: ${groups.join(' ')}`}
            className="flex-row flex-wrap justify-center gap-2 rounded-card border border-surface-edge bg-surface p-4"
          >
            {groups.map((g, i) => (
              <View key={i} className="w-[30%] items-center rounded-row bg-soft py-2">
                <Text className="font-body text-caption text-muted">{i + 1}</Text>
                <Text className="font-mono text-body text-foreground">{g}</Text>
              </View>
            ))}
          </View>
          {/* TODO(spec): the key is also to be shown as a QR code; that needs a QR library, not added yet. */}
          <Button title="I’ve written it down" onPress={() => setStep('check')} />
        </View>
      </Screen>
    );
  }

  if (step === 'check') {
    return (
      <Screen layout="top">
        <View className="gap-6">
          {header}
          <Text className="font-body text-body text-muted">Type two groups from what you wrote down, to make sure it’s right.</Text>
          {asked.map((at, i) => (
            <TextField
              key={at}
              label={`Group ${at + 1}`}
              value={typed[i]!}
              onChangeText={(v) => setTyped((t) => t.map((x, j) => (j === i ? v : x)))}
              autoCapitalize="characters"
              maxLength={4}
            />
          ))}
          {error && (
            <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
              {error}
            </Text>
          )}
          <Button title="Check" onPress={check} disabled={typed.some((t) => t.trim().length < 4)} />
          <Button title="Show the key again" variant="link" onPress={() => setStep('show')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen layout="top">
      <View className="gap-6">
        {header}
        <Text className="font-body text-body text-muted">
          A recovery key opens your backups if you ever forget your master password. It’s shown once, for you to write down; Rahasya never keeps it.
        </Text>
        {during === 'settings' && hadKey && (
          <View className="rounded-card border border-warning bg-soft p-4">
            <Text className="font-body text-label text-foreground">
              A new key replaces your current one for future backups. Backups you already made still open with the old key.
            </Text>
          </View>
        )}
        {error && (
          <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
            {error}
          </Text>
        )}
        <Button title={hadKey ? 'Create new recovery key' : 'Create recovery key'} onPress={create} loading={working} />
        {during === 'setup' && <Button title="Skip for now" variant="link" onPress={finish} />}
      </View>
    </Screen>
  );
}
