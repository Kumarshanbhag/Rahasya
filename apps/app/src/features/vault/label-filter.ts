import { create } from 'zustand';

type LabelFilter = { selected: string[]; toggle(id: string): void; clear(): void };

/** The labels the vault list is filtered by. Shared by the drawer and the list, and kept while moving between groups. */
export const useLabelFilter = create<LabelFilter>()((set) => ({
  selected: [],
  toggle: (id) => set((s) => ({ selected: s.selected.includes(id) ? s.selected.filter((l) => l !== id) : [...s.selected, id] })),
  clear: () => set({ selected: [] }),
}));
