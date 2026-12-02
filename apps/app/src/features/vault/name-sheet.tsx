import { Button, TextField } from '@rahasya/ui';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { Sheet } from './sheet';

type Action = { label: string; danger?: boolean; onPress: () => void };

type Props = {
  title: string;
  /** The name to start from; leave out for a sheet that only asks to confirm. */
  name?: string;
  message?: string;
  /** The main button. Given the trimmed name; the sheet shows the error if it fails. */
  submit: { label: string; danger?: boolean; onPress: (name: string) => Promise<unknown> };
  actions?: Action[];
  onClose: () => void;
};

/** A sheet from the bottom for naming a group or label, or for confirming its deletion, with any extra actions. */
export function NameSheet({ title, name, message, submit, actions = [], onClose }: Props) {
  const [value, setValue] = useState(name ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const asksName = name !== undefined;

  async function confirm() {
    if (asksName && !value.trim()) return setError('Give it a name');
    setError(undefined);
    setBusy(true);
    try {
      await submit.onPress(value.trim());
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet title={title} onClose={onClose}>
      {message && <Text className="font-body text-body text-muted">{message}</Text>}
      {asksName && <TextField label="Name" value={value} onChangeText={setValue} autoCapitalize="words" autoFocus onSubmitEditing={confirm} />}
      {error && (
        <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
          {error}
        </Text>
      )}
      {submit.danger ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={submit.label}
          onPress={confirm}
          disabled={busy}
          className="min-h-14 items-center justify-center rounded-full border border-danger bg-danger-soft"
        >
          <Text className="font-heading text-button text-danger">{submit.label}</Text>
        </Pressable>
      ) : (
        <Button title={submit.label} onPress={confirm} loading={busy} />
      )}
      {actions.map((a) => (
        <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={a.onPress} className="min-h-12 items-center justify-center">
          <Text className={`font-heading text-label ${a.danger ? 'text-danger' : 'text-accent'}`}>{a.label}</Text>
        </Pressable>
      ))}
      <Button title="Cancel" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}
