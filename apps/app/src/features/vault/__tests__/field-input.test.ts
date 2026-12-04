import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fieldInput, fieldProblem, formatDate, parseDate, slashed } from '../field-input';

const field = (kind: Parameters<typeof fieldProblem>[0]['kind'], label: string, value: string) => ({ kind, label, value });

it('reads and writes dates day first, and refuses dates that don’t exist', () => {
  expect(formatDate(new Date(2026, 2, 5))).toBe('05/03/2026');
  expect(parseDate('05/03/2026')).toEqual(new Date(2026, 2, 5));
  expect(parseDate('31/02/2026')).toBeNull();
  expect(parseDate('2026-03-05')).toBeNull();
});

it('puts the slashes in while digits are typed, and lets them be deleted', () => {
  expect(slashed('0503', [2, 2, 4])).toBe('05/03');
  expect(slashed('05/03/20261', [2, 2, 4])).toBe('05/03/2026');
  expect(slashed('05/', [2, 2, 4])).toBe('05');
  expect(slashed('1a2b', [2, 2])).toBe('12');
});

it('checks each kind of field, and leaves empty ones and plain text alone', () => {
  const problems = [
    field('date', 'Date', '31/02/2026'),
    field('text', 'Expiry', '13/27'),
    field('secret', 'Card number', '4111 1111'),
    field('pin', 'CVV', '12'),
    field('email', 'Email', 'me@home'),
    field('link', 'Website', 'not a site'),
    field('phone', 'Helpline', '12'),
  ];
  for (const f of problems) expect(fieldProblem(f)).toBeDefined();
  const fine = [
    field('date', 'Date', '29/02/2028'),
    field('text', 'Expiry', '08/29'),
    field('secret', 'Card number', '4111111111111111'),
    field('pin', 'CVV', '123'),
    field('email', 'Email', 'me@example.com'),
    field('link', 'Website', 'example.com/login'),
    field('link', 'Router', 'http://192.168.0.1'),
    field('text', 'Username', 'anything at all'),
    field('email', 'Email', ''),
    field('phone', 'Helpline', '+91 1800 202 6161'),
    field('number', 'Credit limit', '50000'),
  ];
  for (const f of fine) expect(fieldProblem(f)).toBeUndefined();
});

it('a date field opens Android’s calendar, and the chosen day fills it', () => {
  const set = jest.fn();
  const input = fieldInput(field('date', 'Date', '05/03/2026'), set);
  expect(input.showSoftInputOnFocus).toBe(false);
  input.onFocus?.({} as never);
  const options = jest.mocked(DateTimePickerAndroid.open).mock.calls[0]![0];
  expect(options.value).toEqual(new Date(2026, 2, 5));
  options.onChange?.({ type: 'set', nativeEvent: { timestamp: 0, utcOffset: 0 } }, new Date(2027, 11, 31));
  expect(set).toHaveBeenCalledWith('31/12/2027');
  options.onChange?.({ type: 'neutralButtonPressed', nativeEvent: { timestamp: 0, utcOffset: 0 } });
  expect(set).toHaveBeenLastCalledWith('');
});

it('card numbers and CVVs keep digits only', () => {
  const set = jest.fn();
  fieldInput(field('secret', 'Card number', ''), set).onChangeText('4111 1111-1111');
  expect(set).toHaveBeenCalledWith('411111111111');
});

it('numbers keep digits, phone numbers keep digits, + and spaces, and notes run over several lines', () => {
  const set = jest.fn();
  fieldInput(field('number', 'Credit limit', ''), set).onChangeText('50,000');
  expect(set).toHaveBeenLastCalledWith('50000');
  fieldInput(field('phone', 'Helpline', ''), set).onChangeText('+91 (1800) 202-6161');
  expect(set).toHaveBeenLastCalledWith('+91 1800 2026161');
  expect(fieldInput(field('note', 'Answer', ''), set)).toMatchObject({ multiline: true, autoCapitalize: 'sentences' });
});
