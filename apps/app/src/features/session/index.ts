import { useStore } from 'zustand';
import { bootTime } from '@/lib/device-guard';
import { deviceStore } from './device-store';
import { biometrics } from './fingerprint';
import { createSession } from './session';

/** The one session for the running app. */
export const session = createSession({ device: deviceStore, biometrics, bootTime });

export function useSession<T>(select: (state: ReturnType<typeof session.getState>) => T) {
  return useStore(session, select);
}
