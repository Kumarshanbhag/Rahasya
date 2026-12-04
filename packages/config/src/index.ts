/**
 * Every fixed number from the product requirements (version 2) and docs/SPEC.md ("Product rules and fixed numbers"
 * and "Encryption") lives here, so the screens, the vault and the tests read the same values.
 */

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;

/** A revealed secret hides itself again after this long. */
export const REVEAL_MS = 20 * SECOND;
/** The clipboard is cleared this long after a copy. */
export const CLIPBOARD_CLEAR_MS = 30 * SECOND;
/** Auto-lock when idle, a user setting in minutes. */
export const AUTO_LOCK_MIN = { default: 5, min: 1, max: 60 } as const;
/** Leaving the app locks it at once, or after this grace period if the user chose it. */
export const BACKGROUND_LOCK_MS = { immediately: 0, grace: 30 * SECOND } as const;
/** How often an open vault checks whether it has been idle long enough to lock. */
export const AUTO_LOCK_CHECK_MS = 5 * SECOND;
/** Wrong master passwords: after maxTries a wait of waitMs, doubling with each further failure up to maxWaitMs. */
export const LOCKOUT = { maxTries: 5, waitMs: 30 * SECOND, maxWaitMs: 60 * MINUTE } as const;
/**
 * Fingerprint unlock: the master password is asked for instead after this many failed fingerprint attempts, once
 * this long has passed since it was last typed, and after the phone restarts. The phone's start time is worked out
 * from its clock, so it may wobble by bootToleranceMs without counting as a restart.
 */
export const FINGERPRINT = { maxFailures: 5, passwordEveryMs: 7 * DAY, bootToleranceMs: 60 * SECOND } as const;
/** Unlock budget after Argon2id on a mid-range phone. */
export const UNLOCK_BUDGET_MS = 1.5 * SECOND;
/** Longest name a field can be given. */
export const FIELD_LABEL_MAX = 40;
/** Previous versions kept per entry. */
export const PASSWORD_HISTORY_MAX = 10;
/** Removed fields and edit history are kept this long. */
export const HISTORY_RETENTION_MS = 30 * DAY;
/** The Undo toast after a delete, and how long Trash keeps entries. */
export const UNDO_DELETE_MS = 5 * SECOND;
export const TRASH_RETENTION_MS = 30 * DAY;
/** Groups nest at most this deep. */
export const GROUP_MAX_DEPTH = 3;
/** Security health score range. */
export const HEALTH_SCORE = { min: 0, max: 100 } as const;
/** Security health: a password is old once unchanged this long, and weak below this strength (0 to 4, 3 = Strong). */
export const HEALTH = { oldAfterMs: 365 * DAY, strongEnough: 3 } as const;
/** Animation rules: skippable when longer than skippableOverMs, a quicker version after quickAfterPlays, and timing within toleranceMs of the reference animations. */
export const MOTION = {
  skippableOverMs: 1 * SECOND,
  quickAfterPlays: 3,
  quickFactor: 0.6,
  reducedFadeMs: 200,
  fps: 60,
  toleranceMs: 50,
  /** Cubic-bezier control points: out for entrances, inOut for morphs, spring for pops and badges. */
  easing: { out: [0.2, 0.8, 0.2, 1], inOut: [0.65, 0, 0.35, 1], spring: [0.3, 1.3, 0.5, 1] },
  /** Content rising into place: distance, duration, and the delay between one item and the next. */
  entrance: { risePx: 20, durationMs: 550, staggerMs: 70 },
  /** The three orbit rings around the orb, in a 240-wide box: they draw, turn, then flatten into a circle (scaleY). */
  rings: { rx: 100, ry: 35, anglesDeg: [0, 60, 120], drawMs: 500, turnDeg: 210, closeScaleY: 2.8, strainScaleY: 1.35 },
  /** Letters that scramble, then lock one by one (decrypt) or turn back into dots (encrypt). */
  cipher: {
    glyphs: '#$%&@*?!ΣΞΛ0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
    frameMs: 50,
    decryptStepMs: 45,
    splashStepMs: 180,
    hideStepMs: 28,
    regenerateStepMs: 40,
    addEntryStepMs: 60,
  },
  shockwave: { fromScale: 0.8, toScale: 2.1, peakOpacity: 0.7, durationMs: 700 },
  /** The group drawer springing in from the left. */
  drawer: { springMs: 600 },
  /** Each animation's key moments, in ms from its start, from the reference motion library. */
  timeline: {
    splash: { rings: 100, scramble: 300, decrypt: 800, flatten: 2000, keyhole: 2000, tagline: 2300, total: 2600, dailyTotal: 1200 },
    unlock: { rings: 0, close: 1300, iris: 1450, rise: 1600, total: 2000 },
    wrongPassword: { strain: 1000, keyhole: 1100, clear: 1250, underline: 1300, message: 1400, total: 1500 },
    lock: { close: 700, orb: 900, rings: 1000, locked: 1600, total: 2000 },
    copy: { check: 300, flickerFrom: 450, flickerTo: 700, pill: 450 },
    openEntry: { lift: 200, grow: 550, total: 750, liftPx: 4, liftScale: 1.02 },
    addEntry: { scramble: 500, orb: 1100, stream: 1150, streamStep: 70, keyhole: 2050, morph: 2450, shockwave: 2850, fly: 3450, total: 4000 },
    updateEntry: { stream: 500, streamStep: 90, maxStreamed: 5, morph: 2600, settle: 3400, total: 4250, dimOpacity: 0.22, maxChips: 3 },
    delete: { rowOut: 400, close: 800, total: 1200, undoMs: 5 * SECOND },
    regenerate: { spin: 400, total: 1000 },
    health: { total: 1200 },
    themeSwitch: { total: 750 },
    sync: { check: 1800, total: 2800 },
  },
} as const;
/** Accessibility floors: text contrast ratio and minimum touch target. */
export const CONTRAST_MIN = 4.5;
export const TOUCH_TARGET_PX = 44;

/** Master password (setting up and changing it): a minimum length and a minimum strength score (0 to 4). */
export const MASTER_PASSWORD = { minLength: 12, minScore: 3 } as const;
/** Password generator length range, and how many words a passphrase can have. */
export const GENERATOR = { minLength: 8, maxLength: 64, defaultLength: 18, minWords: 2, maxWords: 8, defaultWords: 5 } as const;

/** Encryption: key derivation and the format every ciphertext blob uses. */
export const CRYPTO = {
  saltBytes: 16,
  keyBytes: 32,
  nonceBytes: 24,
  tagBytes: 16,
  version: 0x01,
  algXChaCha20Poly1305: 0x01,
  /** Starting Argon2id settings; tuned per device class and stored per user. */
  argon2: { memoryKiB: 64 * 1024, iterations: 3, parallelism: 1 },
  /** Never tune memory below 32 MB, or low-end phones get weak protection. */
  argon2Min: { memoryKiB: 32 * 1024, iterations: 1 },
  argon2Max: { memoryKiB: 1024 * 1024, iterations: 20 },
  hkdfInfo: { auth: 'rahasya-auth', wrap: 'rahasya-wrap' },
  /** The optional recovery key: random bytes, shown once in groups of characters. */
  recoveryKeyBytes: 32,
  recoveryGroupLength: 4,
} as const;
/** Version byte, algorithm byte, nonce and tag around every ciphertext. */
export const BLOB_OVERHEAD = 2 + CRYPTO.nonceBytes + CRYPTO.tagBytes;
/** XChaCha20-Poly1305(wrapKey, vaultKey). */
export const WRAPPED_KEY_BYTES = BLOB_OVERHEAD + CRYPTO.keyBytes;
/**
 * Backup files: what a phone will accept before it decrypts anything, so a damaged or hostile file is refused early.
 * Reminders appear once the last backup is this old, and can be snoozed.
 */
export const BACKUP = {
  formatVersion: 1,
  maxFileBytes: 64 * 1024 * 1024,
  maxEntries: 20_000,
  itemBlobMaxBytes: 128 * 1024,
  nameBlobMaxBytes: 1024,
  remindAfterMs: 30 * DAY,
  // TODO(spec): how long "snooze" puts off the backup reminder is not specified; a week for now.
  snoozeMs: 7 * DAY,
} as const;
/**
 * Anonymous usage analytics: events wait on the phone while it is offline. Mixpanel ignores events older than five
 * days, so older ones are dropped; the waiting list is capped so a long time offline can't fill the phone. Text
 * values are kept short so nothing long (a pasted secret, say) can ride along.
 */
export const ANALYTICS = { maxAgeMs: 5 * DAY, maxQueued: 500, maxTextLength: 40 } as const;
