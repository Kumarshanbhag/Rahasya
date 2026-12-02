import { TRASH_RETENTION_MS } from '@rahasya/config';
import { showToast, useReduced } from '@rahasya/motion';
import { avatarColour, Button, Icon, Screen, useTheme } from '@rahasya/ui';
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import { PageHeader } from '@/features/settings/page-header';
import { useVault } from '@/features/vault';
import type { Entry } from './vault-store';
import { daysLeft, trashedEntries } from './vault-list';

const DAYS = TRASH_RETENTION_MS / (24 * 60 * 60 * 1000);

/**
 * Trash: entries deleted in the last 30 days, each with the days left before it is deleted forever (the vault
 * does that by itself when it opens). Restore brings an entry back exactly as it was; Delete forever asks first.
 */
export function TrashScreen() {
  const { color } = useTheme();
  const reduced = useReduced();
  const entries = useVault((s) => s.entries);
  const restore = useVault((s) => s.restore);
  const purge = useVault((s) => s.purge);
  const [confirming, setConfirming] = useState<Entry>();
  const [error, setError] = useState<string>();
  const trashed = trashedEntries(entries);
  const now = new Date();

  async function run(action: () => Promise<void>, done: string) {
    setError(undefined);
    try {
      await action();
      showToast(done);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function deleteForever(entry: Entry) {
    setConfirming(undefined);
    run(() => purge(entry.id), `Deleted ${entry.data.name} forever`);
  }

  return (
    <View className="flex-1">
      <Screen layout="top">
        <View className="gap-5">
          <PageHeader title="Trash" />
          <Text className="font-body text-body text-muted">Deleted entries stay here for {DAYS} days, then they are deleted forever.</Text>

          {trashed.length === 0 && (
            <View className="items-center gap-2 py-16">
              <Icon name="trash" color={color.muted} size={28} />
              <Text className="font-heading text-title text-foreground">Trash is empty</Text>
            </View>
          )}

          {trashed.map((entry) => {
            const left = daysLeft(entry.deletedAt!, now);
            const name = entry.data.name;
            return (
              <Animated.View key={entry.id} exiting={reduced ? undefined : FadeOut.duration(300)} layout={reduced ? undefined : LinearTransition}>
                <View className="min-h-[72px] flex-row items-center gap-3 rounded-card border border-surface-edge bg-surface pl-3.5 pr-2.5">
                  <View className={`size-11 items-center justify-center rounded-row ${avatarColour(name)}`}>
                    <Text className="font-heading text-title text-white">{name.slice(0, 1).toUpperCase()}</Text>
                  </View>
                  <View className="flex-1 py-3">
                    <Text numberOfLines={1} className="font-heading text-body text-foreground">
                      {name}
                    </Text>
                    <Text className={`font-body text-label ${left <= 3 ? 'text-danger' : 'text-muted'}`}>
                      {left === 1 ? '1 day left' : `${left} days left`}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Restore ${name}`}
                    onPress={() => run(() => restore(entry.id), `Restored ${name}`)}
                    className="min-h-11 justify-center rounded-full border border-surface-edge bg-soft px-4"
                  >
                    <Text className="font-heading text-label text-foreground">Restore</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${name} forever`}
                    onPress={() => setConfirming(entry)}
                    className="size-11 items-center justify-center rounded-full bg-danger-soft"
                  >
                    <Icon name="trash" color={color.danger} size={18} />
                  </Pressable>
                </View>
              </Animated.View>
            );
          })}

          {error && (
            <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
              {error}
            </Text>
          )}
        </View>
      </Screen>

      <Modal visible={!!confirming} transparent animationType="fade" onRequestClose={() => setConfirming(undefined)}>
        <View className="flex-1 items-center justify-center bg-black/50 px-5">
          <View accessibilityRole="alert" className="w-full max-w-[420px] gap-4 rounded-card border border-surface-edge bg-background p-6">
            <Text accessibilityRole="header" className="font-heading text-title text-foreground">
              Delete {confirming?.data.name} forever?
            </Text>
            <Text className="font-body text-body text-muted">It can't be brought back, on any device.</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete forever"
              onPress={() => confirming && deleteForever(confirming)}
              className="min-h-14 items-center justify-center rounded-full border border-danger bg-danger-soft"
            >
              <Text className="font-heading text-button text-danger">Delete forever</Text>
            </Pressable>
            <Button title="Cancel" variant="secondary" onPress={() => setConfirming(undefined)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
