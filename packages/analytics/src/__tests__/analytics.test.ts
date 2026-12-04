import { ANALYTICS } from '@rahasya/config';
import { eventProblem, keepSendable, type Queued } from '../index';

jest.mock('react-native', () => ({ AppState: { addEventListener: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return { getItem: jest.fn(async (k: string) => store.get(k) ?? null), setItem: jest.fn(async (k: string, v: string) => void store.set(k, v)) };
});
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', CELLULAR: 'CELLULAR', NONE: 'NONE' },
  getNetworkStateAsync: jest.fn(),
  addNetworkStateListener: jest.fn(),
}));
jest.mock('mixpanel-react-native', () => ({
  Mixpanel: jest.fn().mockImplementation(() => ({ init: jest.fn(async () => {}), track: jest.fn(), flush: jest.fn() })),
}));

const DEVICE = { android_version: '15', api_level: 35, maker: 'realme', model: 'RMX5051', emulator: false, memory_range: '8-12 GB' };
const SECRET = 'correct horse battery staple 42';
const DAY = 24 * 60 * 60 * 1000;
const offline = { type: 'NONE', isConnected: false, isInternetReachable: false };
const wifi = { type: 'WIFI', isConnected: true, isInternetReachable: true };

/** A fresh copy of the module, started with a token, and the fakes it talks to. */
async function started(network: object = wifi, before?: (storage: { setItem: jest.Mock }) => Promise<void>) {
  jest.resetModules();
  await before?.(jest.requireMock('@react-native-async-storage/async-storage'));
  const Network = jest.requireMock('expo-network');
  Network.getNetworkStateAsync.mockResolvedValue(network);
  const analytics: typeof import('../index') = require('../index');
  analytics.startAnalytics({
    token: 'test-token',
    serverURL: 'https://api.example',
    device: DEVICE,
    atCallTime: () => ({ theme: 'holographic', mode: 'dark', vault_size: '0-50' }),
  });
  await flush();
  const mixpanel = jest.mocked(jest.requireMock('mixpanel-react-native').Mixpanel).mock.results.at(-1)!.value;
  const networkChanged: (s: object) => void = Network.addNetworkStateListener.mock.calls.at(-1)[0];
  const appState: (s: string) => void = jest.requireMock('react-native').AppState.addEventListener.mock.calls.at(-1)[1];
  return { ...analytics, mixpanel, networkChanged, appState };
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const sent = (mixpanel: { track: jest.Mock }) => mixpanel.track.mock.calls.map(([event, properties]) => ({ event, properties }));

describe('the tracking plan', () => {
  it('refuses unknown events, unknown properties, values not on the list and long text', () => {
    expect(eventProblem('Vault unlocked', { method: 'fingerprint' })).toBeUndefined();
    expect(eventProblem('Entry deleted')).toBeUndefined();
    expect(eventProblem('Vault opened')).toBe('Unknown event "Vault opened"');
    expect(eventProblem('Vault unlocked', { method: 'fingerprint', username: 'kumar' })).toBe('"Vault unlocked" has no property "username"');
    expect(eventProblem('Vault unlocked', { method: 'face' })).toBe('"method" can\'t be "face"');
    expect(eventProblem('Password copied', { field_type: 'x'.repeat(41) })).toBe('"field_type" is too long');
    expect(eventProblem('Entry edited', { fields_added: 3.5, fields_removed: 0 })).toBe('"fields_added" can\'t be 3.5');
    expect(eventProblem('Backup exported', { location: 'drive', entry_range: '0-50', checked: 'yes' })).toBe('"checked" can\'t be "yes"');
    expect(eventProblem('constructor')).toBe('Unknown event "constructor"');
  });
});

describe('track', () => {
  it('does nothing without a token', async () => {
    jest.resetModules();
    const analytics: typeof import('../index') = require('../index');
    analytics.startAnalytics({ token: undefined, serverURL: 'https://api.example', device: DEVICE, atCallTime: () => ({}) });
    expect(() => analytics.track('Entry deleted')).not.toThrow();
    expect(jest.requireMock('mixpanel-react-native').Mixpanel).not.toHaveBeenCalled();
  });

  it('starts Mixpanel in JavaScript mode, with no automatic events, on the given server', async () => {
    const { mixpanel } = await started();
    expect(jest.requireMock('mixpanel-react-native').Mixpanel).toHaveBeenLastCalledWith('test-token', false, false);
    expect(mixpanel.init).toHaveBeenCalledWith(false, {}, 'https://api.example');
  });

  it('adds the phone, the session, the network and the moment’s theme and vault size to every event', async () => {
    const { track, mixpanel } = await started();
    track('Vault unlocked', { method: 'fingerprint' });
    track('Entry deleted');
    await flush();
    const events = sent(mixpanel);
    expect(events.map((e) => e.event)).toEqual(['Vault unlocked', 'Entry deleted']);
    for (const { properties } of events) {
      expect(properties).toMatchObject({ ...DEVICE, theme: 'holographic', mode: 'dark', vault_size: '0-50', network_type: 'wifi' });
      expect(properties.session_id).toEqual(events[0]!.properties.session_id);
      expect(typeof properties.time).toBe('number');
    }
  });

  it('never sends a password, PIN or hidden field, whichever way it is passed', async () => {
    const { track, mixpanel } = await started();
    // @ts-expect-error not a field type
    track('Password copied', { field_type: SECRET });
    // @ts-expect-error not a property of this event
    track('Password revealed', { field_type: 'secret', value: SECRET });
    // @ts-expect-error not a property of this event
    track('Entry added', { template: 'login', used_generator: true, password: '1234' });
    // @ts-expect-error not an event
    track(SECRET);
    track('Password revealed', { field_type: 'pin' });
    await flush();
    expect(sent(mixpanel)).toHaveLength(1);
    expect(JSON.stringify(mixpanel.track.mock.calls)).not.toMatch(/correct horse|1234/);
  });

  it('keeps events on the phone while offline, and sends them when the network comes back', async () => {
    const { track, mixpanel, networkChanged } = await started(offline);
    track('Entry deleted');
    track('Entry restored');
    await flush();
    expect(mixpanel.track).not.toHaveBeenCalled();
    expect(JSON.parse((await jest.requireMock('@react-native-async-storage/async-storage').getItem('rahasya.analytics.queue')) as string)).toHaveLength(2);
    networkChanged({ type: 'CELLULAR', isConnected: true, isInternetReachable: true });
    await flush();
    expect(sent(mixpanel).map((e) => e.event)).toEqual(['Entry deleted', 'Entry restored']);
    expect(mixpanel.flush).toHaveBeenCalled();
  });

  it('sends what is waiting when the app goes to the background', async () => {
    const { track, mixpanel, appState } = await started();
    const storage = jest.requireMock('@react-native-async-storage/async-storage');
    let release!: () => void;
    storage.setItem.mockImplementationOnce(async () => {}).mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)));
    track('Entry deleted'); // its send is held up while the list is saved
    await flush();
    track('Entry restored'); // arrives while that send is still busy, so it waits
    release();
    await flush();
    expect(sent(mixpanel).map((e) => e.event)).toEqual(['Entry deleted']);
    appState('background');
    await flush();
    expect(sent(mixpanel).map((e) => e.event)).toEqual(['Entry deleted', 'Entry restored']);
  });

  it('keeps an event’s own time, not the time it was sent', async () => {
    const { track, mixpanel, networkChanged } = await started(offline);
    const happened = Date.now();
    track('Entry deleted');
    await flush();
    networkChanged(wifi);
    await flush();
    expect(sent(mixpanel)[0]!.properties.time).toBeGreaterThanOrEqual(happened);
    expect(sent(mixpanel)[0]!.properties.time).toBeLessThanOrEqual(happened + 1000);
  });
});

describe('the waiting list', () => {
  const at = (time: number, n = 0): Queued => ({ event: 'Entry deleted', properties: { n }, time });

  it('drops events older than 5 days, which Mixpanel would ignore', () => {
    const now = 100 * DAY;
    const queue = [at(now - 6 * DAY), at(now - ANALYTICS.maxAgeMs), at(now - ANALYTICS.maxAgeMs + 1), at(now)];
    expect(keepSendable(queue, now)).toEqual([at(now - ANALYTICS.maxAgeMs + 1), at(now)]);
  });

  it('keeps only the newest 500', () => {
    const now = 100 * DAY;
    const queue = Array.from({ length: 520 }, (_, n) => at(now, n));
    const kept = keepSendable(queue, now);
    expect(kept).toHaveLength(500);
    expect(kept[0]!.properties.n).toBe(20);
    expect(kept.at(-1)!.properties.n).toBe(519);
  });

  it('applies both rules to events that waited on the phone across launches', async () => {
    const old = Array.from({ length: 3 }, () => at(Date.now() - 6 * DAY));
    const recent = Array.from({ length: 510 }, (_, n) => at(Date.now() - DAY, n));
    const { mixpanel } = await started(wifi, (storage) => storage.setItem('rahasya.analytics.queue', JSON.stringify([...old, ...recent])));
    await flush();
    expect(mixpanel.track).toHaveBeenCalledTimes(500);
    expect(mixpanel.track.mock.calls[0][1].n).toBe(10);
  });
});
