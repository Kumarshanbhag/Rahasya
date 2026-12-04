import AsyncStorage from '@react-native-async-storage/async-storage';
import { GENERATOR } from '@rahasya/config';
import type { PassphraseOptions, PasswordOptions } from '@rahasya/crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type GeneratorMode = 'password' | 'passphrase';

type GeneratorChoice = {
  mode: GeneratorMode;
  password: PasswordOptions;
  passphrase: PassphraseOptions;
  set: (choice: Partial<Pick<GeneratorChoice, 'mode' | 'password' | 'passphrase'>>) => void;
};

export const PASSWORD_DEFAULTS: PasswordOptions = {
  length: GENERATOR.defaultLength,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
  avoidLookalikes: false,
};
export const PASSPHRASE_DEFAULTS: PassphraseOptions = { words: GENERATOR.defaultWords, digit: false, symbol: false };

/**
 * How the person last set up the generator (password or passphrase, length, kinds of character, word count),
 * kept on this phone until the app is uninstalled. Only settings: never a generated password.
 */
export const useGeneratorChoice = create<GeneratorChoice>()(
  persist(
    (set) => ({
      mode: 'password',
      password: PASSWORD_DEFAULTS,
      passphrase: PASSPHRASE_DEFAULTS,
      set: (choice) => set(choice),
    }),
    {
      name: 'rahasya-generator',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ mode, password, passphrase }) => ({ mode, password, passphrase }),
      // A setting added in a later version starts at its default.
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<GeneratorChoice>;
        return {
          ...current,
          mode: s.mode ?? current.mode,
          password: { ...PASSWORD_DEFAULTS, ...s.password },
          passphrase: { ...PASSPHRASE_DEFAULTS, ...s.passphrase },
        };
      },
    },
  ),
);
