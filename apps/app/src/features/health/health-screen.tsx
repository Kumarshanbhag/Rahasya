import { HEALTH_SCORE, MOTION } from '@rahasya/config';
import { useReduced } from '@rahasya/motion';
import { Button, Icon, Screen, useTheme } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useVault } from '@/features/vault';
import { type Issue, vaultHealth } from './health';

const ISSUE_TEXT: Record<Issue, string> = { weak: 'Weak password', reused: 'Used in another entry', old: 'Not changed in over a year' };
const RING = { size: 168, stroke: 12 };

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
const tone = (score: number) => (score >= 80 ? 'success' : score >= 50 ? 'warning' : 'danger');

/** The score in a ring that draws round as the number counts up to it. */
function ScoreRing({ score }: { score: number }) {
  const { color } = useTheme();
  const reduced = useReduced();
  const [shown, setShown] = useState(reduced ? score : 0);
  useEffect(() => {
    if (reduced) return setShown(score);
    const started = Date.now();
    const tick = setInterval(() => {
      const t = Math.min(1, (Date.now() - started) / MOTION.timeline.health.total);
      setShown(Math.round(score * (1 - (1 - t) ** 3)));
      if (t === 1) clearInterval(tick);
    }, MOTION.cipher.frameMs);
    return () => clearInterval(tick);
  }, [score, reduced]);

  const r = (RING.size - RING.stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Security score"
      aria-valuemin={HEALTH_SCORE.min}
      aria-valuemax={HEALTH_SCORE.max}
      aria-valuenow={score}
      className="items-center justify-center self-center"
      style={{ width: RING.size, height: RING.size }}
    >
      <Svg width={RING.size} height={RING.size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={RING.size / 2} cy={RING.size / 2} r={r} stroke={color.soft} strokeWidth={RING.stroke} fill="none" />
        <Circle
          cx={RING.size / 2}
          cy={RING.size / 2}
          r={r}
          stroke={color[tone(score)]}
          strokeWidth={RING.stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${(length * shown) / HEALTH_SCORE.max} ${length}`}
        />
      </Svg>
      <Text className="font-heading text-page text-foreground">{shown}</Text>
      <Text className="font-body text-caption text-muted">out of {HEALTH_SCORE.max}</Text>
    </View>
  );
}

function Tile({ label, count }: { label: string; count: number }) {
  return (
    <View
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`${label}, ${count}`}
      className="min-h-20 w-[48%] justify-center gap-1 rounded-card border border-surface-edge bg-surface px-4 py-3"
    >
      <Text className={`font-heading text-title ${count ? 'text-danger' : 'text-success'}`}>{count}</Text>
      <Text className="font-body text-label text-muted">{label}</Text>
    </View>
  );
}

/**
 * How safe the vault's passwords are: a score, how many are weak, reused or old, and which entries to fix first.
 * Worked out on this device from the decrypted entries; nothing about it is sent anywhere.
 * TODO(spec): the spec doesn't say what Change and Review do. Change opens the editor (a weak or old password needs a
 * new one); Review opens the entry, for a password that is only reused (the user decides which entry keeps it).
 * TODO(spec): the breached tile waits for breach checks, which the spec puts in a later phase.
 */
export function HealthScreen() {
  const { color } = useTheme();
  const entries = useVault((s) => s.entries);
  const health = useMemo(() => vaultHealth(entries, new Date()), [entries]);

  return (
    <Screen layout="top">
      <View className="gap-6">
        <View className="flex-row items-center gap-3">
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} className="size-11 items-center justify-center rounded-full bg-soft">
            <Icon name="back" color={color.accent} />
          </Pressable>
          <Text accessibilityRole="header" className="font-heading text-title text-foreground">
            Security health
          </Text>
        </View>

        {health.score === null ? (
          <View className="items-center gap-3 py-10">
            <Text className="font-heading text-title text-foreground">Nothing to check yet</Text>
            <Text className="text-center font-body text-body text-muted">Once you save passwords, this shows which ones to make stronger.</Text>
            <View className="mt-2 w-64">
              <Button title="Add a password" onPress={() => router.push('/entry/new')} />
            </View>
          </View>
        ) : (
          <>
            <ScoreRing score={health.score} />

            <View className="flex-row flex-wrap justify-between gap-y-3">
              <Tile label="Weak" count={health.counts.weak} />
              <Tile label="Reused" count={health.counts.reused} />
              <Tile label="Older than a year" count={health.counts.old} />
            </View>

            <View className="gap-3">
              <Text accessibilityRole="header" className="font-heading text-body text-foreground">
                Fix these first
              </Text>
              {health.fixFirst.length === 0 ? (
                <Text className="font-body text-body text-muted">Nothing to fix. Every password is strong, unique and recent.</Text>
              ) : (
                health.fixFirst.map(({ entry, issues }) => {
                  const change = issues.includes('weak') || issues.includes('old');
                  const action = change ? 'Change' : 'Review';
                  return (
                    <View key={entry.id} className="min-h-[72px] flex-row items-center gap-3 rounded-card border border-surface-edge bg-surface px-4 py-3">
                      <View className="flex-1 gap-0.5">
                        <Text numberOfLines={1} className="font-heading text-body text-foreground">
                          {entry.data.name}
                        </Text>
                        {issues.map((issue) => (
                          <Text key={issue} className="font-body text-label text-muted">
                            {ISSUE_TEXT[issue]}
                          </Text>
                        ))}
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${action} ${entry.data.name}`}
                        onPress={() => router.push(change ? `/entry/${entry.id}/edit` : `/entry/${entry.id}`)}
                        className={`min-h-11 justify-center rounded-full px-4 ${change ? 'bg-accent' : 'border border-surface-edge bg-soft'}`}
                      >
                        <Text className={`font-heading text-label ${change ? 'text-on-accent' : 'text-foreground'}`}>{action}</Text>
                      </Pressable>
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}
