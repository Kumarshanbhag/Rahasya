import type { TextInput } from 'react-native';
import { create } from 'zustand';

/** What's typed in the desktop sidebar's search, which filters the vault list next to it. */
export const useDesktopSearch = create<{ query: string; setQuery: (query: string) => void }>()((set) => ({
  query: '',
  setQuery: (query) => set({ query }),
}));

/** The search field on screen, so Ctrl K can put the cursor in it from anywhere. */
export const searchField: { current: TextInput | null } = { current: null };
