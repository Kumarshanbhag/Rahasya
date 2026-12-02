import AsyncStorage from '@react-native-async-storage/async-storage';
import { AUTO_LOCK_CHECK_MS, AUTO_LOCK_MIN, BACKGROUND_LOCK_MS } from '@rahasya/config';
import { leave } from '@rahasya/motion';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { session, useSession } from '@/features/session';

const MINUTE = 60_000;

export type BackgroundLock = keyof typeof BACKGROUND_LOCK_MS;

type AutoLockSetting = {
  /** How long the vault may sit untouched before it locks. */
  minutes: number;
  /** Leaving the app (or the screen turning off) locks it at once, or after a short grace period. */
  background: BackgroundLock;
  setMinutes: (minutes: number) => void;
  setBackground: (background: BackgroundLock) => void;
};

/** Saved on this phone only, like the theme, because it applies before any key is available. */
export const useAutoLockSetting = create<AutoLockSetting>()(
  persist(
    (set) => ({
      minutes: AUTO_LOCK_MIN.default,
      background: 'immediately',
      setMinutes: (minutes) => set({ minutes }),
      setBackground: (background) => set({ background }),
    }),
    { name: 'rahasya-auto-lock', storage: createJSONStorage(() => AsyncStorage) },
  ),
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
 * Mounted once at the app root. While the vault is open, it locks after the chosen idle time, and when the app goes
 * to the background (which includes the screen turning off): at once, or after the grace period if that was chosen.
 * TODO(spec): the vault list plays its closing circle when the Lock button is pressed; an automatic lock skips it,
 * since it can happen on any screen, and shows only the unlock screen's "Locked".
 */
export function useAutoLock() {
  const unlocked = useSession((s) => s.status === 'unlocked');
  const minutes = useAutoLockSetting((s) => s.minutes);
  const background = useAutoLockSetting((s) => s.background);

  useEffect(() => {
    if (!unlocked) return;
    markActive();
    const grace = BACKGROUND_LOCK_MS[background];
    let leftAt = 0;
    let graceTimer: ReturnType<typeof setTimeout> | undefined;
    const idleTooLong = () => !paused && Date.now() - lastActive >= minutes * MINUTE;
    const check = setInterval(() => idleTooLong() && lockVault(), AUTO_LOCK_CHECK_MS);
    const app = AppState.addEventListener('change', (state) => {
      if (paused) return;
      if (state === 'background') {
        if (!grace) return lockVault();
        leftAt = Date.now();
        graceTimer = setTimeout(lockVault, grace);
        return;
      }
      if (state !== 'active') return;
      clearTimeout(graceTimer);
      // Coming back: timers may not have run while the phone slept, so check both limits straight away.
      if ((leftAt && Date.now() - leftAt >= grace) || idleTooLong()) lockVault();
      leftAt = 0;
    });
    // The web has no touch responder for keys and wheels, so it listens on the page itself.
    const events = ['pointerdown', 'keydown', 'wheel'] as const;
    if (Platform.OS === 'web') events.forEach((e) => document.addEventListener(e, markActive, true));
    return () => {
      clearInterval(check);
      clearTimeout(graceTimer);
      app.remove();
      if (Platform.OS === 'web') events.forEach((e) => document.removeEventListener(e, markActive, true));
    };
  }, [unlocked, minutes, background]);
}
