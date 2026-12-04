<div align="center">

# Rahasya

**रहस्य, "secret": an offline, zero-knowledge password manager for Android.**

Your vault lives only on your phone, encrypted. It opens with your fingerprint or master password, and moves<br>between phones as one encrypted backup file. There is no server and no account; the only network use is<br>anonymous usage analytics, which never includes anything from the vault.

[![CI](https://github.com/Kumarshanbhag/Rahasya/actions/workflows/ci.yml/badge.svg)](https://github.com/Kumarshanbhag/Rahasya/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-SDK%2057-000020?logo=expo&logoColor=white)
![Android](https://img.shields.io/badge/Android-9%2B-3DDC84?logo=android&logoColor=white)

[Features](#features) · [Security](#security) · [Analytics](#analytics) · [How it works](#how-the-encryption-works) · [Getting started](#getting-started) · [Roadmap](#roadmap)

</div>

## Features

- 🔐 **Zero-knowledge vault:** passwords, cards, notes and custom fields are encrypted with XChaCha20-Poly1305 on the phone; storage only ever holds ciphertext.
- 👆 **Fingerprint unlock:** Android's own fingerprint prompt opens the vault; the key waits in Android's secure storage. The master password is still asked for after a restart, once a week, and after 5 failed fingerprints.
- 💾 **Encrypted backups:** export one sealed `.rhs` file to Google Drive, Downloads or a USB stick; it is read back and checked before it counts as saved. Restore it on a new phone, or update one phone from another's backup: the newer edit wins and older passwords go into history.
- 🗝️ **Optional recovery key:** shown once to write down, never kept on the phone; it opens your backups if you forget the master password.
- 🗂️ **Organised:** groups nested up to three levels, labels, favourites, search, sort, and any field added, removed or dragged into order on any kind of entry.
- 🧰 **Everyday tools:** a password and passphrase generator (2 to 8 random words, with a number or special character if you want), a security health score (weak, reused and old passwords), copy that clears the clipboard after 30 seconds, earlier passwords kept for each entry, and a 30-day Trash with restore.
- 🎨 **Themes and motion:** Daylight, Glass wallet and Holographic themes with light, dark and auto modes. All animations respect the system's reduced-motion setting.

## Screenshots

<table>
  <tr>
    <td align="center"><img src=".github/assets/theme-daylight.png" width="240" alt="Welcome screen in the Daylight theme"><br><sub>Daylight</sub></td>
    <td align="center"><img src=".github/assets/theme-glass-wallet.png" width="240" alt="Welcome screen in the Glass wallet theme"><br><sub>Glass wallet</sub></td>
    <td align="center"><img src=".github/assets/theme-holographic.png" width="240" alt="Welcome screen in the Holographic theme"><br><sub>Holographic</sub></td>
  </tr>
  <tr>
    <td align="center"><img src=".github/assets/vault.png" width="240" alt="The vault list with search and sort"><br><sub>Vault</sub></td>
    <td align="center"><img src=".github/assets/entry.png" width="240" alt="An entry with masked password, reveal and copy buttons"><br><sub>Entry</sub></td>
    <td></td>
  </tr>
</table>

## Security

| Protection | What it does |
| --- | --- |
| Network for analytics only | Only `packages/analytics` may use the network (a lint rule and a test); it sends the fixed, anonymous events listed under [Analytics](#analytics) and nothing from the vault |
| Fingerprint check | Android's prompt, strong sensors only, no PIN or pattern fallback, before the stored vault key is read |
| Growing lockout | After 5 wrong master passwords, a 30 s wait that doubles with each further failure, kept across restarts |
| Auto-lock | After 1 to 60 minutes untouched, and when you leave the app or the screen turns off (at once, or after 30 s) |
| No screenshots | Screenshots, screen recording and the recent-apps preview are blocked. **Turned off for now** while testing on a phone; must be on again before a release |
| No Android backup | Android's cloud backup and phone-to-phone transfer are turned off; the vault leaves only as your encrypted backup file |
| Sealed backups | Any change to a backup file is detected; files with weakened Argon2id settings are refused before anything is written |
| Sensitive clipboard | Copied passwords are cleared after 30 s by Android itself, even while you're in another app, and on Android 13+ never show in the clipboard preview |
| Quiet keyboard | Password fields, even when shown, are passwords to the keyboard, so it doesn't learn or suggest them |
| Overlay protection | Taps are ignored while another app draws over Rahasya |

## Analytics

Always on, with no consent prompt (owner's choice: a personal project). Events go to Mixpanel through one function, `track(eventName, eventData)` in `packages/analytics`; anything not in the list below (an unknown event or property, a value not on its list, text over 40 characters) is dropped. Mixpanel runs in JavaScript mode with no automatic events, autocapture or session replay, and identifies the install by a random ID, never an account or device ID.

| Event | Properties |
| --- | --- |
| Setup completed | `recovery_key` (created, skipped), `fingerprint` (on, off), `first_backup` (now, later) |
| Vault unlocked | `method` (fingerprint, master password) |
| Unlock failed | `method`, `attempt` (1, 2, 3, 4, 5+) |
| Entry added | `template` (login, bank, card, wifi, note), `used_generator` (yes/no) |
| Entry edited | `fields_added`, `fields_removed` (0 to 99) |
| Entry deleted, Entry restored | none |
| Password copied, Password revealed | `field_type` (text, number, note, date, email, phone, link, secret, pin, totp; `all` for a list row's copy-everything button) |
| Backup exported | `location` (drive, downloads, other), `entry_range` (0-50, 51-250, 251-1000, 1000+), `checked` (yes/no) |
| Backup restored | `unlocked_with` (master password, recovery key), `result` (success, failed checks, wrong password) |
| Updated from backup | `added`, `updated`, `trashed` (0, 1-10, 11-50, 51+) |
| Backup reminder | `action` (shown, backed up, snoozed) |
| Theme changed | `theme` (glass-wallet, holographic), `mode` (light, dark, auto) |

**Every event also carries** Android version and API level; phone maker, model and type; emulator or real phone; memory range; screen size and text scale; fingerprint hardware and StrongBox support; app version, build number and build (dev, production); timezone, language and region setting; a random session ID per launch; and, as the event happens, network type, theme and mode, and vault size range. City, region and country come from Mixpanel's reading of the connection; the app never asks for location.

**Never sent:** passwords, PINs, hidden fields or any other field values; entry names, usernames, websites, group or label names, emails, exact counts, device or account IDs, GPS location.

**Sending:** events wait on the phone and go out when Wi-Fi or mobile data is available, when the network comes back and when the app goes to the background. Events older than 5 days are dropped (Mixpanel ignores them), and at most 500 wait.

**Setting it up:** one Mixpanel project for now; every event's `build` property (dev, production) tells test use from real use. Copy `apps/app/.env.example` to `apps/app/.env` and fill in the project's token and its region's server. For the APK built on GitHub, add the same token as the repository secret `MIXPANEL_TOKEN` and the server as the variable `MIXPANEL_SERVER_URL`. Without a token, analytics stays off.

## How the encryption works

```mermaid
flowchart LR
  P[Master password] -->|Argon2id| M[masterKey]
  M -->|HKDF| W[wrapKey]
  W -->|unwraps| V[vaultKey]
  R[Recovery key, optional] -->|unwraps a second copy| V
  F[Fingerprint] -->|Android Keystore releases| V
  V -->|XChaCha20-Poly1305| E[Encrypted entries, groups, labels]
  E --> D[(Phone storage)]
  E --> B[Backup file .rhs]
```

The vault key is made once, at setup. It is stored only locked: under the master password, under the recovery key if you make one, and in the Keystore behind your fingerprint. Changing the master password locks the same key again, so no entry is re-encrypted. A forgotten master password can't be reset; the recovery key is the only way back into a backup.

## Tech stack

| Layer | Technology |
| --- | --- |
| App | Expo SDK 57, Expo Router, React 19, Uniwind (Tailwind classes), Reanimated 4, zustand |
| Encryption | libsodium: Argon2id, HKDF, XChaCha20-Poly1305 |
| Phone | expo-secure-store (Keystore), expo-local-authentication, expo-screen-capture, expo-file-system and expo-document-picker (system file picker), one small local Kotlin module |
| Analytics | mixpanel-react-native (JavaScript mode); expo-device, expo-application, expo-localization and expo-network for what every event says about the phone |
| Monorepo | pnpm workspaces, Turborepo, TypeScript (strict) |
| Tests | Jest, React Native Testing Library |
| Quality | ESLint, Prettier, CodeQL, Semgrep, `pnpm audit` |

## Repository layout

```
apps/
  app/                      The Android app (Expo)
  app/modules/rahasya-device  Boot time, sensitive clipboard, overlay protection, StrongBox check (Kotlin)
  app/plugins/              Build plugins: no Android backup or phone-to-phone transfer
packages/
  analytics/                track(): the tracking plan, the waiting list, the only network code
  config/                   Every fixed number and rule: limits, timers, animation timings
  crypto/                   All encryption, run on the phone
  tokens/                   Themes, type and spacing; generates the CSS variables
  ui/                       Shared components
  motion/                   Animations, haptics and toasts
docs/
  ARTIFACTS.md              Every plan and design, and which match version 2
  SPEC.md                   The implementation spec (version 1; the PRD leads until it is rewritten)
```

## Getting started

**You need:** Node 22+ and pnpm 10.

```bash
pnpm install
pnpm build
```

### In a browser (quickest, for checking screens)

```bash
pnpm --filter @rahasya/app web
```

Open http://localhost:6001: set up a vault, add entries, lock and unlock, export a backup (it downloads) and restore it in a private window. There is no fingerprint in a browser, and the browser preview isn't shipped.

### Getting the APK from GitHub (no account or install needed)

Every push to `main` builds the release APK on GitHub's servers ([`.github/workflows/apk.yml`](.github/workflows/apk.yml)). To build one by hand: on GitHub, open **Actions → Android APK → Run workflow**. When the run finishes (about 15 to 20 minutes), download **rahasya-apk** under **Artifacts** at the bottom of the run page. It's a zip holding `rahasya-<commit>.apk` and its SHA-256 checksum; artifacts are kept for 30 days.

On the phone, open the APK and allow installing from that app once. It's signed with Android's debug key for now, which is fine for testing. A later APK signed with Rahasya's own key won't install over it, so Android will ask to uninstall the test one first. Uninstalling deletes the vault on that phone, so export a backup before switching.

### Building the APK with EAS

APKs can also be built in the cloud on EAS, Expo's build service; you need a free [Expo account](https://expo.dev). Once, from `apps/app`:

```bash
npx eas-cli@latest login
npx eas-cli@latest init
```

Then, from the repository root, build the kind of APK you need:

```bash
pnpm --filter @rahasya/app build:apk       # standalone offline APK to install and test
pnpm --filter @rahasya/app build:release   # the release APK
pnpm --filter @rahasya/app build:dev       # development build that loads code from your computer
```

For analytics in EAS builds, add `EXPO_PUBLIC_MIXPANEL_TOKEN` and `EXPO_PUBLIC_MIXPANEL_SERVER_URL` as EAS environment variables.

Each build takes about 10 to 20 minutes and ends with a download link and a QR code. Open it on the phone and install the APK; Android asks you to allow installing from your browser once.

| Script | EAS profile | What it is |
| --- | --- | --- |
| `build:apk` | `preview` | A standalone APK. Everything is inside it, so it works in airplane mode (analytics waits for the network) |
| `build:release` | `production` | The release APK; its version number goes up by itself |
| `build:dev` | `development` | Loads the code from Metro on your computer, with live reload. Start Metro with `pnpm --filter @rahasya/app start` and open the app on the phone on the same Wi-Fi. Rebuild after a native module is added |

To build on your own computer instead, install Android Studio (for the Android SDK) and JDK 17, then add `--local` to the command, for example `npx eas-cli@latest build --platform android --profile preview --local` in `apps/app`.

Before sharing an APK, publish its SHA-256 checksum so people can check their copy wasn't changed: `shasum -a 256 <file>.apk`.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm build` | Builds the shared packages |
| `pnpm typecheck` | Type-checks every package |
| `pnpm test` | Runs every package's tests |
| `pnpm lint` | ESLint across the repository |
| `pnpm format` / `pnpm format:check` | Formats with Prettier / checks formatting, as CI does |
| `pnpm --filter @rahasya/app web` | The browser preview on port 6001 |
| `pnpm --filter @rahasya/app start` | Metro, for a development build on a phone |
| `pnpm --filter @rahasya/app build:apk` | Builds a standalone APK on EAS (also `build:release`, `build:dev`) |
| `pnpm --filter @rahasya/tokens build` | Regenerates the theme CSS after a token change |

## Roadmap

- [x] Version 1: synced vault with API, web app and admin console (archived at the tag `v0-server-sync`)
- [x] Offline vault on the phone, encrypted
- [x] Setup, fingerprint unlock, recovery key, growing lockout, change master password
- [x] Encrypted backup, restore on a new phone, update from another phone's backup, reminders
- [x] Anonymous usage analytics (Mixpanel), queued while offline
- [x] Screenshot blocking, network for analytics only, no Android backup, sensitive clipboard, quiet keyboard, overlay protection
- [ ] Signed APK on GitHub Releases with a SHA-256 checksum, R8 shrinking, threat model
- [ ] Live 2FA codes, import from Chrome and Bitwarden, duplicate warning, "ask before revealing" per group
- [ ] Android autofill

## Conventions

- **Secrets stay in `packages/crypto`:** plaintext secrets, master passwords and keys are never logged, sent or stored unencrypted.
- **Numbers live only in `packages/config`:** import a rule; never hard-code it.
- **Test first:** write a failing test, then the code.
- **Comments explain purpose:** say what code does for the user and why, not what the next line already says.
- **Backup format:** any change bumps its version, and older backups must still open.

## Decisions that differ from the spec

The PRD (version 2) and the spec are the source of truth; these are the owner's decisions where the build departs from them or fills a gap. Each gap is marked `TODO(spec)` in the code.

| Area | Spec | Built |
| --- | --- | --- |
| Whole product (version 2, 1 Dec 2026) | Synced vault: API, web app, admin console, accounts | **Offline-only Android app.** The server version is archived at the git tag `v0-server-sync`; the spec is to be rewritten. See [`docs/ARTIFACTS.md`](docs/ARTIFACTS.md) |
| Vault storage on the phone | `expo-sqlite` rows of ciphertext | **One encrypted document per vault in AsyncStorage** (SQLite-backed on Android). Entries, group and label names stay sealed with the vault key exactly as before; switch to `expo-sqlite` rows if a vault grows past a few thousand entries |
| Browser | No web app | A **browser preview for development only** (master password, downloads for backups); never shipped |
| Required fields | Name, username and password on a login | Only the name; any field can be removed and any added, on every kind of entry |
| Field suggestions | Bank entries only | Suggestions for every kind of entry, never repeating a kind of field or one the entry already has |
| Recovery key | Shown as character groups and a QR code | Character groups only; the QR code needs a library not yet added |
| Fingerprint key | Released from the Keystore by the fingerprint itself (StrongBox when available); invalidated when a new fingerprint is enrolled | **Android's standard fingerprint prompt, then the key is read from secure storage** (owner's choice, 3 Dec 2026: simpler and more reliable across phones). Adding a fingerprint to the phone no longer switches fingerprint unlock off by itself |
| Screenshot blocking | On | **Off while testing** (owner's choice, 3 Dec 2026), so problems can be screenshotted; a TODO in `apps/app/src/app/_layout.tsx` marks it to turn back on before release |
| Backup of a different vault, on a phone that has one | Not specified | **A warning, then an option to replace this phone's vault** with the backup, opened with that backup's master password; offers to export the current vault first. The backup is written before the switch, the old vault's data is deleted after it, and fingerprint unlock turns off |
| Copy button on a card in the list | Copies the password | **Copies everything** (owner's choice, 3 Dec 2026): the name, every filled-in field as "Label: value", and the notes. Each field still has its own copy button inside the entry |
| Naming added fields | The field takes its kind's name | **Any name**: picking a kind asks for one (owner's choice, 3 Dec 2026); suggestions keep their own names |
| Passphrase length | 4 to 8 words | **2 to 8 words** (owner's choice, 3 Dec 2026); the strength meter shows how weak 2 or 3 words are |
| Clipboard clear | Cleared after 30 s | **Always cleared after 30 s, even if something else was copied since** (owner's choice, 3 Dec 2026), so it also works while Rahasya is in the background |
| Backup reminder snooze | Not specified | A week |
| Analytics device properties | Registered as Mixpanel super properties | **Stamped on each event when it happens**, because events can wait offline for days and super properties would carry the sending launch's session ID and app version |
| Analytics server | Not specified | Set per build (`EXPO_PUBLIC_MIXPANEL_SERVER_URL`), so it matches the Mixpanel project's data-residency region |
| "Entry deleted" | Not specified | Counted when an entry moves to Trash; deleting from Trash for good isn't counted |
| "Password copied" from a list row | Not specified | `field_type` is `all`, since that button copies every field |
| Backup progress | The sync animation | A spinner on the button for now |
| Dependency provenance check | — | `trustPolicy` is off for now (a legitimate package lacked provenance); the one-week release delay stays on |

The PRD's open questions (start date, "wipe after 10 failures", Play Store) are listed in [`docs/ARTIFACTS.md`](docs/ARTIFACTS.md).
