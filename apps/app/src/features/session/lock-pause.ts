/**
 * When the vault was last touched, and whether auto-lock is paused. In its own file, with no imports, so the
 * fingerprint and file-picker code can pause auto-lock without loading the session.
 */
let lastActive = Date.now();
let paused = 0;

/** Called on every tap, scroll or key press: the idle time starts again. */
export const markActive = () => {
  lastActive = Date.now();
};

export const lastActiveAt = () => lastActive;
export const autoLockPaused = () => paused > 0;

/**
 * Keeps the vault open while something this app opened is in front of it: the system file picker or share sheet,
 * or the fingerprint prompt. On Android these send the app to the background, which would otherwise lock it.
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
