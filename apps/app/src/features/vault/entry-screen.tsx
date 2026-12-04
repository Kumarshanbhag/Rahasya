import { EVENT, track } from '@rahasya/analytics';
import { Glide, leave, Rise, take } from '@rahasya/motion';
import { avatarColour, Button, CopyButton, Icon, Screen, SecretField, useTheme } from '@rahasya/ui';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useVault } from '@/features/vault';
import { copySecret } from '@/lib/clipboard';
import { type Field, type FieldKind, isHidden, TEMPLATES } from './entry';

/** Copies a field's value, and counts the copy (only the kind of field, never its value). */
function copyField(value: string, kind: FieldKind) {
  copySecret(value);
  track(EVENT.PASSWORD_COPIED, { field_type: kind });
}
const revealed = (kind: FieldKind) => () => track(EVENT.PASSWORD_REVEALED, { field_type: kind });
import { groupPath } from './groups';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
const day = (iso: string) => new Date(iso).toLocaleDateString();

function Badge({ text }: { text: string }) {
  return <Text className="overflow-hidden rounded-full bg-accent px-2 py-0.5 font-heading text-caption text-on-accent">{text}</Text>;
}

function VisibleField({ field, badge }: { field: Field; badge?: string }) {
  const { color } = useTheme();
  return (
    <View className="gap-1.5">
      <View className="flex-row items-center gap-2 px-1.5">
        <Text className="font-body text-label text-muted">{field.label}</Text>
        {badge && <Badge text={badge} />}
      </View>
      <View className="min-h-14 flex-row items-center gap-1 rounded-input border border-surface-edge bg-surface pl-5 pr-1.5">
        <Text selectable className="flex-1 py-3 font-body text-body text-foreground">
          {field.value}
        </Text>
        {field.kind === 'link' && (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open ${field.label}`}
            onPress={() => Linking.openURL(/^https?:\/\//.test(field.value) ? field.value : `https://${field.value}`)}
            className="size-11 items-center justify-center rounded-full bg-soft"
          >
            <Icon name="open" color={color.accent} size={18} />
          </Pressable>
        )}
        <CopyButton label={`Copy ${field.label}`} onCopy={() => copyField(field.value, field.kind)} />
      </View>
    </View>
  );
}

/** One entry: visible fields in full, hidden ones masked with show and copy, earlier passwords, and Trash. */
type Props = {
  /** The entry to show; taken from the address when left out. */
  id?: string;
  /** Leaving the page, such as after moving it to Trash. Goes back by default. */
  onClose?: () => void;
  /** Opens the editor; the edit page by default. */
  onEdit?: () => void;
};

export function EntryScreen({ id: given, onClose = goBack, onEdit }: Props = {}) {
  const { color } = useTheme();
  const params = useLocalSearchParams<{ id: string }>();
  const id = given ?? params.id;
  const entry = useVault((s) => s.entries[id]);
  const save = useVault((s) => s.save);
  const trash = useVault((s) => s.trash);
  const groups = useVault((s) => s.groups);
  const labels = useVault((s) => s.labels);
  // Opened from a list row: its avatar glides from the row into this page's header.
  const [openedFrom] = useState(() => {
    const note = take('openedFrom');
    return note?.id === id ? note.icon : undefined;
  });
  // Back from editing (this page stays mounted underneath): mark what changed and what was added for a moment.
  const [marks, setMarks] = useState<{ updated: string[]; added: string[] }>();
  useFocusEffect(
    useCallback(() => {
      const note = take('updated');
      if (note?.id !== id) return;
      setMarks(note);
      const clear = setTimeout(() => setMarks(undefined), 6000);
      return () => clearTimeout(clear);
    }, [id]),
  );
  const badgeFor = (label: string) => (marks?.added.includes(label) ? 'Added' : marks?.updated.includes(label) ? 'Updated' : undefined);
  const [error, setError] = useState<string>();

  if (!entry) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center gap-4">
          <Text className="font-heading text-title text-foreground">This entry isn't in your vault</Text>
          <Button title="Back to vault" variant="secondary" onPress={onClose} />
        </View>
      </Screen>
    );
  }

  const { data } = entry;
  const run = (action: () => Promise<unknown>) => action().catch((e: Error) => setError(e.message));
  const toggleFavourite = () =>
    run(() => save({ id: entry.id, data: { ...data, favourite: !data.favourite }, groupId: entry.groupId, labelIds: entry.labelIds }));
  // The list shows the row leaving, with Undo, when it comes back into view.
  const moveToTrash = () =>
    run(async () => {
      await trash(entry.id);
      leave('trashed', { id: entry.id, name: data.name });
      onClose();
    });

  return (
    <Screen layout="top">
      <View className="gap-5">
        <View className="flex-row items-center justify-between">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onClose}
            className="size-11 items-center justify-center rounded-full bg-soft"
          >
            <Icon name="back" color={color.accent} />
          </Pressable>
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit"
              onPress={() => (onEdit ? onEdit() : router.push(`/entry/${entry.id}/edit`))}
              className="size-11 items-center justify-center rounded-full bg-soft"
            >
              <Icon name="edit" color={color.accent} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={data.favourite ? 'Remove from favourites' : 'Add to favourites'}
              onPress={toggleFavourite}
              className={`size-11 items-center justify-center rounded-full ${data.favourite ? 'bg-accent' : 'bg-soft'}`}
            >
              <Icon name="star" color={data.favourite ? color.onAccent : color.accent} />
            </Pressable>
          </View>
        </View>

        <View className="gap-1">
          <Glide from={openedFrom}>
            <View className={`mb-2 size-14 items-center justify-center rounded-card ${avatarColour(data.name)}`}>
              <Text className="font-heading text-page text-white">{data.name.slice(0, 1).toUpperCase()}</Text>
            </View>
          </Glide>
          <Text accessibilityRole="header" className="font-heading text-page text-foreground">
            {data.name}
          </Text>
          <Text className="font-body text-label text-muted">{TEMPLATES[data.template].label}</Text>
          {entry.groupId && groups[entry.groupId] && <Text className="font-body text-label text-muted">{groupPath(groups, entry.groupId).join(' › ')}</Text>}
          {entry.labelIds.some((l) => labels[l]) && (
            <View className="mt-1 flex-row flex-wrap gap-1.5">
              {entry.labelIds
                .filter((l) => labels[l])
                .map((l) => (
                  <Text
                    key={l}
                    className="overflow-hidden rounded-full border border-surface-edge bg-soft px-2.5 py-0.5 font-heading text-caption text-foreground"
                  >
                    {labels[l]!.name}
                  </Text>
                ))}
            </View>
          )}
        </View>

        {/* The name is a field on the edit page too, and often one people need to copy (a Wi-Fi network, a bank). */}
        <VisibleField field={{ id: 'name', label: TEMPLATES[data.template].nameLabel, kind: 'text', value: data.name }} badge={badgeFor('Name')} />

        {data.fields.map((field, i) => (
          <Rise key={field.id} index={i} delayMs={openedFrom ? 200 : 0}>
            {isHidden(field.kind) ? (
              <SecretField
                label={field.label}
                value={field.value}
                onCopy={(v) => copyField(v, field.kind)}
                onReveal={revealed(field.kind)}
                badge={badgeFor(field.label)}
              />
            ) : (
              <VisibleField field={field} badge={badgeFor(field.label)} />
            )}
          </Rise>
        ))}

        {data.notes ? (
          <View className="gap-1.5">
            <Text className="px-1.5 font-body text-label text-muted">Notes</Text>
            <View className="flex-row items-start gap-1 rounded-card border border-surface-edge bg-surface py-1.5 pl-4 pr-1.5">
              <Text selectable className="flex-1 py-2.5 font-body text-body text-foreground">
                {data.notes}
              </Text>
              <CopyButton label="Copy notes" onCopy={() => copyField(data.notes, 'note')} />
            </View>
          </View>
        ) : null}

        {data.passwordHistory.length > 0 && (
          <View className="gap-3">
            <Text className="font-heading text-body text-foreground">Earlier passwords</Text>
            {data.passwordHistory.map((past) => (
              <SecretField
                key={`${past.fieldId}-${past.changedAt}`}
                label={`${past.label}, changed ${day(past.changedAt)}`}
                value={past.value}
                onCopy={(v) => copyField(v, 'secret')}
                onReveal={revealed('secret')}
              />
            ))}
          </View>
        )}

        <Text className="font-body text-label text-muted">
          Created {day(entry.createdAt)} · Changed {day(entry.updatedAt)}
        </Text>
        {error && <Text className="font-body text-label text-danger">{error}</Text>}
        <Button title="Move to Trash" variant="secondary" onPress={moveToTrash} />
      </View>
    </Screen>
  );
}
