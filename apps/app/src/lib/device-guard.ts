import { requireOptionalNativeModule } from 'expo';

type Native = { bootTime(): number; copySensitive(text: string): Promise<void> };

// The app's own Android module (apps/app/modules/rahasya-device). Missing in the browser preview, in tests and in
// a development build made before it was added; every caller copes with that.
const native = requireOptionalNativeModule<Native>('RahasyaDevice');

/** When the phone last started, to the second; null where it can't be known. */
export const bootTime = () => (native ? Math.round(native.bootTime() / 1000) * 1000 : null);

/** Copies with Android 13's sensitive flag so the clipboard preview stays hidden; null where that isn't available. */
export const copySensitive = native ? (text: string) => native.copySensitive(text) : null;
