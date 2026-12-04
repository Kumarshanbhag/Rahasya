import { EVENT, track } from '@rahasya/analytics';
import { generatePassword } from '@rahasya/crypto';
import { leave, Seal, take } from '@rahasya/motion';
import { avatarColour, Button, GlassOrb, Icon, Screen, StrengthMeter, TextField, useTheme } from '@rahasya/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useGeneratorChoice } from '@/features/generator/generator-choice';
import { useVault } from '@/features/vault';
import { GenerateButton, Redraw } from './generate-button';
import { strengthOf } from '@/lib/password-strength';
import { blankEntry, type EntryData, type Field, isHidden, type Template, TEMPLATES } from './entry';
import { PlacementFields } from './placement-fields';
import { AddFieldButton, AddFieldSheet } from './add-field-sheet';
import { newField } from './edit-draft';
import { fieldInput, fieldProblem } from './field-input';

/** Fields a password generator makes sense for. A card number or recovery code is hidden too, but never generated. */
const isPassword = (field: Field) => field.kind === 'secret' && /password/i.test(field.label);

const TEMPLATE_ORDER: Template[] = ['login', 'bank', 'card', 'wifi', 'note'];

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Adding an entry: pick what kind it is, fill in what's known (only the name is required), generate a strong
 * password if needed, and save. The entry is encrypted on this device before it is sent.
 */
/** `onClose` gets the new entry's id once saved, nothing when cancelled; going back is the default. */
export function AddEntryScreen({ onClose = goBack, groupId: given }: { onClose?: (savedId?: string) => void; groupId?: string } = {}) {
  const save = useVault((s) => s.save);
  const groups = useVault((s) => s.groups);
  const { color } = useTheme();
  // Adding from a group's page files the entry in that group.
  const { group } = useLocalSearchParams<{ group?: string }>();
  const start = given ?? group;
  const [groupId, setGroupId] = useState<string | null>(() => (start && groups[start] ? start : null));
  const [labelIds, setLabelIds] = useState<string[]>([]);
  // Saving plays the sealing animation; the page closes when both it and the save are done.
  const [sealing, setSealing] = useState(false);
  const pending = useRef<{ saved?: string; sealed?: boolean }>({});
  const [generated, setGenerated] = useState(0);
  const fromGenerator = useRef(false);
  const [entry, setEntry] = useState<EntryData>(() => {
    // Arriving from the generator's "Use password": the new login starts with that password.
    const start = blankEntry('login');
    const generated = take('generated');
    const password = start.fields.find((f) => f.kind === 'secret');
    if (generated && password) password.value = generated.password;
    fromGenerator.current = !!generated;
    return start;
  });
  const [error, setError] = useState<string>();
  // Field problems show once saving is tried, and clear as each is fixed.
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const template = TEMPLATES[entry.template];

  const [sheet, setSheet] = useState(false);
  const removeField = (id: string) => setEntry((e) => ({ ...e, fields: e.fields.filter((f) => f.id !== id) }));
  const setField = (id: string, value: string) => setEntry((e) => ({ ...e, fields: e.fields.map((f) => (f.id === id ? { ...f, value } : f)) }));

  // Switching kind mid-way must not lose what was typed: a filled field fills the new kind's field of the same name,
  // or stays as an extra field.
  function chooseTemplate(next: Template) {
    setEntry((e) => {
      const typed = e.fields.filter((f) => f.value.trim());
      const blank = blankEntry(next).fields;
      const fields = blank.map((f) => typed.find((t) => t.label === f.label && t.kind === f.kind) ?? f);
      return { ...blankEntry(next), name: e.name, notes: e.notes, fields: [...fields, ...typed.filter((t) => !fields.includes(t))] };
    });
  }

  function leaveIfDone() {
    const { saved, sealed } = pending.current;
    if (!saved || !sealed) return;
    leave('saved', { id: saved });
    onClose(saved);
  }

  async function submit() {
    if (!entry.name.trim()) return setError('Give this entry a name');
    setChecked(true);
    if (entry.fields.some((f) => fieldProblem(f))) return setError('Fix the fields marked above');
    setError(undefined);
    setSaving(true);
    pending.current = {};
    setSealing(true);
    try {
      const { id } = await save({ data: entry, groupId, labelIds });
      track(EVENT.ENTRY_ADDED, { template: entry.template, used_generator: fromGenerator.current || generated > 0 });
      pending.current.saved = id;
      leaveIfDone();
    } catch (e) {
      setSealing(false);
      setError((e as Error).message);
      setSaving(false);
    }
  }

  const sealedFields = [template.nameLabel, ...entry.fields.filter((f) => f.value).map((f) => f.label)];
  return (
    <View className="flex-1">
      <Screen layout="top">
        <View className="gap-5">
          <View className="flex-row items-center justify-between">
            <Button title="Cancel" variant="link" onPress={() => onClose()} />
            <Text accessibilityRole="header" className="font-heading text-title text-foreground">
              New {template.label.toLowerCase()}
            </Text>
            <View className="w-16" />
          </View>

          <View className="flex-row flex-wrap gap-2">
            {TEMPLATE_ORDER.map((t) => {
              const selected = t === entry.template;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  aria-selected={selected}
                  onPress={() => chooseTemplate(t)}
                  className={`min-h-11 justify-center rounded-full px-4 ${selected ? 'bg-accent' : 'border border-surface-edge bg-soft'}`}
                >
                  <Text className={`font-heading text-label ${selected ? 'text-on-accent' : 'text-foreground'}`}>{TEMPLATES[t].label}</Text>
                </Pressable>
              );
            })}
          </View>

          <TextField label={template.nameLabel} value={entry.name} onChangeText={(name) => setEntry((e) => ({ ...e, name }))} autoCapitalize="words" />

          {entry.fields.map((field) => (
            <View key={field.id} className="gap-2">
              <TextField
                label={field.label}
                value={field.value}
                {...fieldInput(field, (value) => setField(field.id, value))}
                secret={isHidden(field.kind)}
                error={checked ? fieldProblem(field) : undefined}
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${field.label}`}
                    onPress={() => removeField(field.id)}
                    className="size-11 items-center justify-center rounded-full bg-danger-soft"
                  >
                    <Icon name="minus" color={color.danger} size={18} />
                  </Pressable>
                }
              />
              {isPassword(field) && (
                <View className="flex-row items-center justify-between gap-3 px-1.5">
                  <View className="flex-1">
                    {field.value ? (
                      <Redraw playKey={generated}>
                        <StrengthMeter score={strengthOf(field.value, [entry.name])} />
                      </Redraw>
                    ) : null}
                  </View>
                  <GenerateButton
                    label={field.label}
                    onPress={() => {
                      // The generator's remembered settings: length and kinds of character.
                      setField(field.id, generatePassword(useGeneratorChoice.getState().password));
                      setGenerated((n) => n + 1);
                    }}
                  />
                </View>
              )}
            </View>
          ))}

          <AddFieldButton onPress={() => setSheet(true)} />

          <TextField label="Notes" value={entry.notes} onChangeText={(notes) => setEntry((e) => ({ ...e, notes }))} multiline autoCapitalize="sentences" />

          <PlacementFields groupId={groupId} labelIds={labelIds} onGroup={setGroupId} onLabels={setLabelIds} />

          {error && (
            <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
              {error}
            </Text>
          )}
          <Button title="Save to vault" onPress={submit} loading={saving} />
        </View>
      </Screen>
      <AddFieldSheet
        visible={sheet}
        template={entry.template}
        existing={entry.fields.map((f) => f.label)}
        onClose={() => setSheet(false)}
        onPick={(label, kind) => {
          const { isNew: _new, ...field } = newField(label, kind);
          setEntry((e) => ({ ...e, fields: [...e.fields, field] }));
          setSheet(false);
        }}
      />
      {sealing && (
        <Seal
          name={entry.name}
          fields={sealedFields}
          orb={<GlassOrb />}
          colors={color.accentGradient}
          background={color.background}
          card={
            <View className="min-h-[72px] flex-row items-center gap-3 rounded-card border border-surface-edge bg-surface px-3.5">
              <View className={`size-11 items-center justify-center rounded-row ${avatarColour(entry.name)}`}>
                <Text className="font-heading text-title text-white">{entry.name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <Text numberOfLines={1} className="flex-1 font-heading text-body text-foreground">
                {entry.name}
              </Text>
            </View>
          }
          onDone={() => {
            pending.current.sealed = true;
            leaveIfDone();
          }}
        />
      )}
    </View>
  );
}
