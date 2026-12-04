import { entryRange } from '@rahasya/analytics';
import { useStore } from 'zustand';
import { session } from '@/features/session';
import { useLabelFilter } from './label-filter';
import { vaultDisk } from './vault-disk';
import { createVault } from './vault-store';

/** The one vault for the running app, kept encrypted in the phone's own storage. */
const vault = createVault({ disk: vaultDisk, session });

// Decrypted entries live only while the vault is open.
session.subscribe((s) => {
  if (s.status !== 'unlocked') {
    vault.getState().clear();
    useLabelFilter.getState().clear();
  }
});

// The size of the vault the last time it was open, for analytics, which only ever sees it as a range.
let lastSize: number | undefined;
vault.subscribe((s) => {
  if (session.getState().status === 'unlocked') lastSize = Object.values(s.entries).filter((e) => !e.deletedAt).length;
});
/** How many entries the vault holds, as a range; null until it has been opened since the app started. */
export const vaultSizeRange = () => (lastSize === undefined ? null : entryRange(lastSize));

/** Reads the vault from storage again, after a restore or merge wrote to it. */
export const reloadVault = () => vault.getState().sync();

export function useVault<T>(select: (state: ReturnType<typeof vault.getState>) => T) {
  return useStore(vault, select);
}
