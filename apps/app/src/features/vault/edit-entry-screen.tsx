import { EVENT, track } from '@rahasya/analytics';
import { type FieldChange, leave, Reseal, showToast } from '@rahasya/motion';
import { avatarColour, Button, FieldRow, GlassOrb, Screen, TextField, useTheme } from '@rahasya/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useVault } from '@/features/vault';
import { AddFieldButton, AddFieldSheet } from './add-field-sheet';
import { applyDraft, changeSummary, type DraftField, draftChanges, dropIndex, isReordered, moveField, newField, rowState, startDraft } from './edit-draft';
import { isHidden, TEMPLATES } from './entry';
import { fieldInput, fieldProblem } from './field-input';
import { PlacementFields } from './placement-fields';
import { ReorderRow } from './reorder-row';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Editing an entry: tap a value to change it (marked Edited; changing it back clears the mark), remove optional
 * fields (marked "Will be removed", with Undo until saved), add fields from a sheet (marked New), then save. The
 * changes are re-encrypted on this device while the update animation plays; the entry page then marks what
 * changed and a toast sums it up. Fields can be dragged into a new order by their grip.
 */
export function EditEntryScreen({ id: given, onClose = goBack }: { id?: string; onClose?: () => void } = {}) {
  const { color } = useTheme();
  const params = useLocalSearchParams<{ id: string }>();
  const id = given ?? params.id;
  const entry = useVault((s) => s.entries[id]);
  const save = useVault((s) => s.save);
  const [name, setName] = useState(entry?.data.name ?? '');
  const [notes, setNotes] = useState(entry?.data.notes ?? '');
  const [fields, setFields] = useState<DraftField[]>(() => (entry ? startDraft(entry.data) : []));
  const [groupId, setGroupId] = useState(entry?.groupId ?? null);
  const [labelIds, setLabelIds] = useState(entry?.labelIds ?? []);
  const [sheet, setSheet] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [saving, setSaving] = useState(false);
  // Field problems show once saving is tried, and clear as each is fixed.
  const [checked, setChecked] = useState(false);
  // The page closes once the entry is saved and the update animation has played. The changes are captured when
  // Save is pressed: the vault replaces the entry with the saved version as soon as the save returns.
  const pending = useRef<{ saved?: boolean; sealed?: boolean; changes: FieldChange[] }>({ changes: [] });
  const heights = useRef<number[]>([]);

  if (!entry) {
    return (
      <Screen>
        <View className="items-center gap-4">
          <Text className="font-heading text-title text-foreground">This entry isn't in your vault</Text>
          <Button title="Back to vault" variant="secondary" onPress={() => router.replace('/')} />
        </View>
      </Screen>
    );
  }

  const original = entry.data;
  const template = TEMPLATES[original.template];
  const draft = { name, notes, fields };
  const sameLabels = labelIds.length === entry.labelIds.length && labelIds.every((l) => entry.labelIds.includes(l));
  const changes: FieldChange[] = [
    ...draftChanges(original, draft),
    ...(groupId !== entry.groupId ? [{ label: 'Group', change: 'edited' as const }] : []),
    ...(sameLabels ? [] : [{ label: 'Labels', change: 'edited' as const }]),
    ...(isReordered(original, fields) ? [{ label: 'Field order', change: 'edited' as const }] : []),
  ];
  const unsaved = changes.filter((c) => c.change !== 'same').length;

  const update = (fieldId: string, change: Partial<DraftField>) => setFields((list) => list.map((f) => (f.id === fieldId ? { ...f, ...change } : f)));
  const move = (from: number, to: number) => setFields((list) => moveField(list, from, to));
  // Only what is typed now is checked: a value saved before these checks doesn't stop other changes being saved.
  const problemOf = (field: DraftField) => (['new', 'edited'].includes(rowState(field, original)) ? fieldProblem(field) : undefined);

  function finish() {
    const { saved, sealed, changes: done } = pending.current;
    if (!saved || !sealed) return;
    leave('updated', {
      id: entry!.id,
      updated: done.filter((c) => c.change === 'edited').map((c) => c.label),
      added: done.filter((c) => c.change === 'new').map((c) => c.label),
    });
    showToast(changeSummary(done));
    onClose();
  }

  async function submit() {
    if (!name.trim()) return setMessage({ text: 'Give this entry a name', error: true });
    if (!unsaved) return setMessage({ text: 'Nothing to save yet' });
    setChecked(true);
    if (fields.some(problemOf)) return setMessage({ text: 'Fix the fields marked above', error: true });
    setMessage(undefined);
    pending.current = { changes };
    setSaving(true);
    try {
      await save({ id: entry!.id, data: applyDraft(original, draft), groupId, labelIds });
      track(EVENT.ENTRY_EDITED, {
        fields_added: Math.min(99, fields.filter((f) => f.isNew && !f.removing && f.value.trim()).length),
        fields_removed: Math.min(99, fields.filter((f) => f.removing && !f.isNew).length),
      });
      pending.current.saved = true;
      finish();
    } catch (e) {
      pending.current = { changes: [] };
      setSaving(false);
      setMessage({ text: (e as Error).message, error: true });
    }
  }

  return (
    <View className="flex-1">
      <Screen layout="top">
        <View className="gap-5">
          <View className="flex-row items-center justify-between gap-3">
            <Button title="Cancel" variant="link" onPress={onClose} />
            <View className="flex-1 items-center">
              <Text accessibilityRole="header" className="font-heading text-title text-foreground">
                Edit {template.label.toLowerCase()}
              </Text>
              {unsaved > 0 && (
                <Text accessibilityLiveRegion="polite" className="font-body text-caption text-muted">
                  {unsaved} unsaved {unsaved === 1 ? 'change' : 'changes'}
                </Text>
              )}
            </View>
            <View className="w-16" />
          </View>

          <FieldRow label={template.nameLabel} value={name} onChangeText={setName} state={name.trim() === original.name ? 'same' : 'edited'} required />

          {fields.map((field, index) => (
            <ReorderRow
              key={field.id}
              label={field.label}
              index={index}
              count={fields.length}
              onHeight={(i, h) => (heights.current[i] = h)}
              onDrop={(from, dy) => move(from, dropIndex(heights.current.slice(0, fields.length), from, dy))}
              onMove={move}
            >
              <FieldRow
                label={field.label}
                value={field.value}
                {...fieldInput(field, (value) => update(field.id, { value }))}
                state={rowState(field, original)}
                secret={isHidden(field.kind)}
                error={checked ? problemOf(field) : undefined}
                // A field just added goes away at once; an existing one is only marked until the entry is saved.
                onRemove={() => (field.isNew ? setFields((list) => list.filter((f) => f.id !== field.id)) : update(field.id, { removing: true }))}
                onUndo={() => update(field.id, { removing: false })}
              />
            </ReorderRow>
          ))}

          <AddFieldButton onPress={() => setSheet(true)} />

          <TextField
            label="Notes"
            value={notes}
            onChangeText={setNotes}
            multiline
            autoCapitalize="sentences"
            labelExtra={
              notes !== original.notes ? (
                <Text className="overflow-hidden rounded-full bg-accent px-2 py-0.5 font-heading text-caption text-on-accent">Edited</Text>
              ) : undefined
            }
          />

          <PlacementFields groupId={groupId} labelIds={labelIds} onGroup={setGroupId} onLabels={setLabelIds} />

          {message && (
            <Text accessibilityLiveRegion="polite" className={`font-body text-label ${message.error ? 'text-danger' : 'text-muted'}`}>
              {message.text}
            </Text>
          )}
          <Button title="Save changes" onPress={submit} loading={saving} />
        </View>
      </Screen>

      <AddFieldSheet
        visible={sheet}
        template={original.template}
        existing={fields.filter((f) => !f.removing).map((f) => f.label)}
        onClose={() => setSheet(false)}
        onPick={(label, kind) => {
          setFields((list) => [...list, newField(label, kind)]);
          setSheet(false);
        }}
      />

      {saving && (
        <Reseal
          name={name.trim()}
          changes={pending.current.changes}
          orb={<GlassOrb />}
          colors={color.accentGradient}
          background={color.background}
          card={
            <View className="min-h-[72px] flex-row items-center gap-3 rounded-card border border-surface-edge bg-surface px-3.5">
              <View className={`size-11 items-center justify-center rounded-row ${avatarColour(name.trim() || original.name)}`}>
                <Text className="font-heading text-title text-white">{(name.trim() || original.name).slice(0, 1).toUpperCase()}</Text>
              </View>
              <Text numberOfLines={1} className="flex-1 font-heading text-body text-foreground">
                {name.trim()}
              </Text>
            </View>
          }
          onDone={() => {
            pending.current.sealed = true;
            finish();
          }}
        />
      )}
    </View>
  );
}
