import AsyncStorage from '@react-native-async-storage/async-storage';
import { ANALYTICS } from '@rahasya/config';
import * as Network from 'expo-network';
import { Mixpanel } from 'mixpanel-react-native';
import { AppState } from 'react-native';
import { type AnalyticsEvent, type EventData, eventProblem } from './events';

export * from './events';

/**
 * Anonymous usage analytics, the app's only use of the network. Screens call track(); this is the only code that
 * talks to Mixpanel (a lint rule and a test keep it that way). Events wait on the phone and go out when Wi-Fi or
 * mobile data is available, when the network comes back, and when the app goes to the background.
 */

type Value = string | number | boolean | null;
export type Properties = Record<string, Value>;
export type Queued = { event: string; properties: Properties; time: number };

const QUEUE_KEY = 'rahasya.analytics.queue';

/** What may still be sent: nothing Mixpanel would ignore for its age, and only the newest events past the cap. */
export const keepSendable = (queue: Queued[], now: number) => queue.filter((e) => now - e.time < ANALYTICS.maxAgeMs).slice(-ANALYTICS.maxQueued);

/** Long text is cut short, so a phone model name can't push anything else along with it. */
const fit = (p: Properties): Properties =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, ANALYTICS.maxTextLength) : v]));

// Random for each launch of the app; not tied to the phone or the person.
const sessionId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

let mixpanel: Mixpanel | null = null;
let device: Properties = {};
let atCallTime: () => Properties = () => ({});
let queue: Queued[] = [];
let loaded: Promise<void> = Promise.resolve();
let network = { online: false, type: 'none' };
let sending = false;

const save = () => loaded.then(() => AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue))).catch(() => undefined);

async function send() {
  if (!mixpanel || !network.online || sending) return;
  sending = true;
  try {
    await loaded;
    const batch = keepSendable(queue, Date.now());
    queue = [];
    await save();
    // Each event keeps the time it happened, not the time it was sent.
    for (const e of batch) mixpanel.track(e.event, { ...e.properties, time: e.time });
    if (batch.length) mixpanel.flush();
  } catch {
    // Analytics never gets in the way of the app.
  } finally {
    sending = false;
  }
}

type Start = {
  token?: string;
  serverURL?: string;
  /** About the phone and the app, read once at startup and added to every event. */
  device: Properties;
  /** Read for each event as it happens: theme and mode, vault size range. */
  atCallTime: () => Properties;
};

/** Starts analytics once, at app launch. Without a token (or server) it stays off and track() does nothing. */
export function startAnalytics(start: Start) {
  try {
    if (mixpanel || !start.token || !start.serverURL) return;
    device = fit(start.device);
    atCallTime = start.atCallTime;
    // JavaScript mode, no automatic events. Mixpanel makes its own random ID for this install (no account or
    // device ID), and works out city, region and country from the connection; the app never asks for location.
    mixpanel = new Mixpanel(start.token, false, false);
    mixpanel.init(false, {}, start.serverURL).catch(() => undefined);
    loaded = AsyncStorage.getItem(QUEUE_KEY)
      .then((stored) => {
        queue = keepSendable([...(stored ? (JSON.parse(stored) as Queued[]) : []), ...queue], Date.now());
      })
      .catch(() => undefined);
    const onNetwork = (s: Network.NetworkState) => {
      const type =
        s.type === Network.NetworkStateType.WIFI ? 'wifi' : s.type === Network.NetworkStateType.CELLULAR ? 'mobile' : s.isConnected ? 'other' : 'none';
      network = { online: !!s.isConnected && s.isInternetReachable !== false, type };
      void send();
    };
    Network.getNetworkStateAsync().then(onNetwork, () => undefined);
    Network.addNetworkStateListener(onNetwork);
    AppState.addEventListener('change', (state) => state === 'background' && void send());
  } catch {
    mixpanel = null;
  }
}

/**
 * Records one event from the tracking plan. Anything outside the plan (an unknown event or property, a value not
 * on its list, text over 40 characters) is dropped. Never throws and never waits.
 */
export function track<E extends AnalyticsEvent>(eventName: E, eventData?: EventData<E>): void {
  try {
    const problem = eventProblem(eventName, eventData);
    if (problem) {
      if (typeof __DEV__ !== 'undefined' && __DEV__) console.warn(`Analytics event dropped: ${problem}`);
      return;
    }
    if (!mixpanel) return;
    const now = Date.now();
    const properties = { ...device, ...fit(atCallTime()), session_id: sessionId, network_type: network.type, ...eventData };
    queue = keepSendable([...queue, { event: eventName, properties, time: now }], now);
    void save();
    void send();
  } catch {
    // Analytics never gets in the way of the app.
  }
}
