import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Keyboard, Platform, type TextInputProps } from 'react-native';
import type { Field } from './entry';

/**
 * How each field is typed in and checked, shared by adding and editing an entry. Dates come from Android's calendar
 * and read day first (DD/MM/YYYY); a card's expiry is MM/YY; numbers, card numbers and CVVs take digits only; a
 * note runs over several lines in sentences; phone numbers, emails and links are checked before saving. Values
 * saved before these rules stay as they are until that field is edited.
 */

type Shape = 'date' | 'expiry' | 'card number' | 'cvv' | 'pin' | 'number' | 'phone' | 'email' | 'link' | 'note' | 'text';

// Card fields are plain text and secret fields, told apart by their name.
function shapeOf({ kind, label }: Pick<Field, 'kind' | 'label'>): Shape {
  if (kind === 'date' || kind === 'email' || kind === 'link' || kind === 'number' || kind === 'phone' || kind === 'note') return kind;
  if (kind === 'text' && /expir|valid thru/i.test(label)) return 'expiry';
  if (kind === 'secret' && /card number/i.test(label)) return 'card number';
  if (kind === 'pin') return /cvv|cvc/i.test(label) ? 'cvv' : 'pin';
  return 'text';
}

const pad = (n: number) => String(n).padStart(2, '0');
export const formatDate = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

/** A real calendar date written DD/MM/YYYY, or null (31/02/2026 is not one). */
export function parseDate(text: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);
  return d.getDate() === day && d.getMonth() === month - 1 ? d : null;
}

/** Digits only, with a slash put in as each group fills: "0503" becomes "05/03". */
export function slashed(text: string, groups: number[]) {
  let rest = text.replace(/\D/g, '');
  const parts: string[] = [];
  for (const size of groups) {
    if (!rest) break;
    parts.push(rest.slice(0, size));
    rest = rest.slice(size);
  }
  return parts.join('/');
}

const digitsOnly = (text: string) => text.replace(/\D/g, '');

/** What is wrong with a field's value, or nothing. An empty field is always fine. */
export function fieldProblem(field: Pick<Field, 'kind' | 'label' | 'value'>): string | undefined {
  const value = field.value.trim();
  if (!value) return undefined;
  switch (shapeOf(field)) {
    case 'date':
      return parseDate(value) ? undefined : 'Enter a real date as DD/MM/YYYY';
    case 'expiry':
      return /^(0[1-9]|1[0-2])\/\d{2}$/.test(value) ? undefined : 'Enter the expiry as MM/YY';
    case 'card number':
      return /^\d{12,19}$/.test(value) ? undefined : 'A card number is 12 to 19 digits';
    case 'cvv':
      return /^\d{3,4}$/.test(value) ? undefined : 'A CVV is 3 or 4 digits';
    case 'phone':
      return /^\+?\d[\d ]{5,19}$/.test(value) ? undefined : 'Enter a phone number: digits, with + for the country code';
    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? undefined : 'This doesn’t look like an email address';
    case 'link':
      return /^(https?:\/\/\S+|[^\s/]+\.\S+)$/i.test(value) ? undefined : 'This doesn’t look like a web address';
    default:
      return undefined;
  }
}

/** The keyboard, length and formatting for a field's input, and on Android the calendar for a date. */
export function fieldInput(
  field: Pick<Field, 'kind' | 'label' | 'value'>,
  set: (value: string) => void,
): Partial<TextInputProps> & { onChangeText: (text: string) => void } {
  switch (shapeOf(field)) {
    case 'date': {
      const typed = { placeholder: 'DD/MM/YYYY', keyboardType: 'number-pad' as const, maxLength: 10, onChangeText: (t: string) => set(slashed(t, [2, 2, 4])) };
      if (Platform.OS !== 'android') return typed;
      // Tapping the field opens the calendar instead of the keyboard; "Clear" empties it.
      const open = () =>
        DateTimePickerAndroid.open({
          value: parseDate(field.value) ?? new Date(),
          mode: 'date',
          neutralButton: { label: 'Clear' },
          onChange: (event, date) => {
            if (event.type === 'set' && date) set(formatDate(date));
            if (event.type === 'neutralButtonPressed') set('');
            // Leaving the field lets the next tap open the calendar again.
            Keyboard.dismiss();
          },
        });
      return { ...typed, showSoftInputOnFocus: false, caretHidden: true, onFocus: open };
    }
    case 'expiry':
      return { placeholder: 'MM/YY', keyboardType: 'number-pad', maxLength: 5, onChangeText: (t) => set(slashed(t, [2, 2])) };
    case 'card number':
      return { keyboardType: 'number-pad', maxLength: 19, onChangeText: (t) => set(digitsOnly(t)) };
    case 'cvv':
      return { keyboardType: 'number-pad', maxLength: 4, onChangeText: (t) => set(digitsOnly(t)) };
    case 'pin':
      return { keyboardType: 'number-pad', onChangeText: set };
    case 'number':
      return { keyboardType: 'number-pad', onChangeText: (t) => set(digitsOnly(t)) };
    case 'phone':
      return { keyboardType: 'phone-pad', autoComplete: 'off', maxLength: 20, onChangeText: (t) => set(t.replace(/[^\d+ ]/g, '')) };
    case 'note':
      return { multiline: true, autoCapitalize: 'sentences', onChangeText: set };
    case 'email':
      return { keyboardType: 'email-address', autoComplete: 'off', onChangeText: set };
    case 'link':
      return { keyboardType: 'url', onChangeText: set };
    default:
      return { onChangeText: set };
  }
}
