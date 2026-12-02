import AsyncStorage from '@react-native-async-storage/async-storage';
import { AUTO_LOCK_CHECK_MS, AUTO_LOCK_MIN } from '@rahasya/config';
import { leave } from '@rahasya/motion';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { session, useSession } from '@/features/session';

const MINUTE = 60_000;

/** How long the vault may sit untouched before it locks. Saved on this device only, like the theme. */
export const useAutoLockSetting = create<{ minutes: number; setMinutes: (minutes: number) => void }>()(
  persist((set) => ({ minutes: AUTO_LOCK_MIN.default, setMinutes: (minutes) => set({ minutes }) }), {
    name: 'rahasya-auto-lock',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);

let lastActive = Date.now();
let paused = 0;

/** Called on every tap, scroll or key press: the idle time starts again. */
export const markActive = () => {
  lastActive = Date.now();
};

/**
 * Keeps the vault open while something this app opened is in front of it, such as the system share sheet, which
 * sends the app to the background on Android.
 */
export async function pauseAutoLock<T>(during: () => Promise<T>): Promise<T> {
  paused++;
  try {
    return await during();
  } finally {
    paused--;
    markActive();
  }
}

/** Locks like the Lock button does: the key is forgotten and the unlock screen shows "Locked". */
export function lockVault() {
  session.getState().lock();
  leave('locked', true);
  router.replace('/unlock');
}

/**
 * Mounted once at the app root. While the vault is open, it locks after the chosen idle time, and at once when the
 * app goes to the background or the browser tab is hidden (the web reports a hidden tab as background).
 * TODO(spec): the vault list plays its closing circle when the Lock button is pressed; an automatic lock skips it,
 * since it can happen on any screen, and shows only the unlock screen's "Locked".
 */
export function useAutoLock() {
  const unlocked = useSession((s) => s.status === 'unlocked');
  const minutes = useAutoLockSetting((s) => s.minutes);

  useEffect(() => {
    if (!unlocked) return;
    markActive();
    const idleTooLong = () => !paused && Date.now() - lastActive >= minutes * MINUTE;
    const check = setInterval(() => idleTooLong() && lockVault(), AUTO_LOCK_CHECK_MS);
    const app = AppState.addEventListener('change', (state) => {
      if (paused) return;
      // Coming back after the phone slept: timers may not have run, so check the idle time straight away.
      if (state === 'background' || (state === 'active' && idleTooLong())) lockVault();
    });
    // The web has no touch responder for keys and wheels, so it listens on the page itself.
    const events = ['pointerdown', 'keydown', 'wheel'] as const;
    if (Platform.OS === 'web') events.forEach((e) => document.addEventListener(e, markActive, true));
    return () => {
      clearInterval(check);
      app.remove();
      if (Platform.OS === 'web') events.forEach((e) => document.removeEventListener(e, markActive, true));
    };
  }, [unlocked, minutes]);
}
