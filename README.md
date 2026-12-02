<div align="center">

# Rahasya

**रहस्य, "secret": a zero-knowledge password manager for Android and the web.**

> [!IMPORTANT]
> **Version 2 is under way:** Rahasya is becoming an offline-only Android app with fingerprint unlock and encrypted backup files, and the server, web app and admin console are being removed. This README still describes the server version until the release. Plans and their status: [`docs/ARTIFACTS.md`](docs/ARTIFACTS.md).

Every password is encrypted on your device before it goes anywhere. The server stores only ciphertext,<br>so even someone with full access to the database can't read a vault.

[![CI](https://github.com/Kumarshanbhag/Rahasya/actions/workflows/ci.yml/badge.svg)](https://github.com/Kumarshanbhag/Rahasya/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-SDK%2057-000020?logo=expo&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)

[Features](#features) · [Screenshots](#screenshots) · [How it works](#how-the-encryption-works) · [Getting started](#getting-started) · [Roadmap](#roadmap)

</div>

## Features

- 🔐 **Zero-knowledge vault:** passwords, cards, notes and custom fields are encrypted with XChaCha20-Poly1305 on the device.
- 📱 **One codebase, three layouts:** an Expo app that ships as an Android APK and as a web app, with a three-pane layout (sidebar, list, entry) on desktop browsers and keyboard shortcuts (Ctrl K, ↑ ↓, Enter, C, E, Esc).
- ✈️ **Works offline:** unlocking happens on the device, and other devices pick up changes through revision-based sync.
- 🗂️ **Organised:** groups nested up to three levels, labels, favourites, search, sort, and any field added, removed or dragged into order on any kind of entry.
- 🛡️ **Account security:** a recovery kit, two-step sign-in with authenticator codes, a device list with remote sign-out, lockout after wrong passwords, auto-lock when idle or in the background, and master-password changes that never re-encrypt entries.
- 🧰 **Everyday tools:** a password generator, a security health score (weak, reused and old passwords), copy that clears the clipboard after 30 seconds, earlier passwords kept for each entry, and a 30-day Trash with restore.
- 🎨 **Themes and motion:** Daylight, Glass wallet and Holographic themes with light, dark and auto modes. All animations respect the system's reduced-motion setting.
- 🏢 **Built for organisations:** an admin console (Next.js) with Google sign-in, roles, a tamper-evident audit log, and opt-in emergency recovery that opens a vault key only in the admin's browser, with the organisation's offline key.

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
    <td align="center"><img src=".github/assets/settings.png" width="240" alt="Settings with profile, theme picker and devices"><br><sub>Settings</sub></td>
  </tr>
</table>

## How the encryption works

```mermaid
flowchart LR
  P[Master password] -->|Argon2id| M[masterKey]
  M -->|HKDF| A[authKey]
  M -->|HKDF| W[wrapKey]
  A -->|sent at sign-in| S[(Server: stores only an Argon2id hash)]
  W -->|unwraps| V[vaultKey]
  V -->|XChaCha20-Poly1305| E[Encrypted entries]
  E --> S
```

The master password never leaves the device. The server checks the format of each encrypted blob and stores it, but has no key to open it. A forgotten master password can't be reset, so the recovery kit is the only way back in.

## Tech stack

| Layer | Technology |
| --- | --- |
| App (Android and web) | Expo SDK 57, Expo Router, React 19, Uniwind (Tailwind classes), Reanimated 4, zustand |
| Admin console | Next.js 16, Tailwind CSS 4, Google Identity Services |
| API | NestJS 11, Prisma 7, PostgreSQL 16 |
| Encryption | libsodium: Argon2id, HKDF, XChaCha20-Poly1305, sealed boxes |
| Monorepo | pnpm workspaces, Turborepo, TypeScript (strict) |
| Tests | Jest, React Native Testing Library, Supertest, Vitest and Testing Library (admin console) |
| Quality | ESLint, Prettier, CodeQL, Semgrep, `pnpm audit` |

## Repository layout

```
apps/
  api/            NestJS API: accounts, vault sync, devices, two-step sign-in, admin, audit log, recovery
  api/prisma/     Database schema and migrations
  app/            The vault app for Android and the web (Expo)
  admin/          The admin console (Next.js, port 3001)
packages/
  config/         Every fixed number and rule: limits, timers, animation timings
  crypto/         All encryption, run on the device
  api-client/     Typed functions for every API call
  tokens/         Themes, type and spacing; generates the CSS variables
  ui/             Shared components
  motion/         Animations, haptics and toasts
docs/
  SPEC.md         The product and implementation spec: the source of truth
  DEPLOYMENT.md   Staging and production setup, releases, backups and rollbacks
```

## Getting started

**You need:** Node 22+, pnpm 10 and Docker.

| Service | Address |
| --- | --- |
| PostgreSQL (Docker) | `localhost:4001`, user and password `rahasya` |
| API | http://localhost:5001 |
| Web app | http://localhost:6001 |
| Admin console | http://localhost:3001 |

**1. Install and start the database.** Run these from the repository root, one at a time:

```bash
pnpm install
docker compose up -d
cp apps/api/.env.example apps/api/.env
cp apps/app/.env.example apps/app/.env
cp apps/admin/.env.example apps/admin/.env.local
```

The `docker compose` step starts Postgres with two databases, `rahasya` and `rahasya_test`.

**2. Add the API's secrets.** Fill `JWT_SECRET` and `DATA_KEY` in `apps/api/.env`. Create each value with:

```bash
openssl rand 32 | base64
```

**3. Set up the database and build:**

```bash
pnpm --filter @rahasya/api db:deploy
pnpm build
```

**4. Start the API and the web app**, each in its own terminal:

```bash
pnpm --filter @rahasya/api dev
```

```bash
pnpm --filter @rahasya/app web
```

Open http://localhost:6001: create an account, save the recovery kit, add an entry, lock and unlock. In the browser's developer tools, the Network tab shows only base64 keys and encrypted blobs, never your master password.

**5. The admin console (optional).** Admins sign in with Google, so the console needs a Google OAuth client id ([how to make one](docs/DEPLOYMENT.md#4a-vercel-admin-console); add `http://localhost:3001` as its JavaScript origin). Put it in `GOOGLE_CLIENT_ID` in `apps/api/.env` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in `apps/admin/.env.local`, then create yourself as the super admin and start the console:

```bash
pnpm --filter @rahasya/api admin setup-super-admin you@gmail.com "Your Name"
```

```bash
pnpm --filter @rahasya/admin dev
```

Open http://localhost:3001 and sign in with that Google account.

> [!TIP]
> If the web app shows "Element type is invalid" after you pull new code, restart it with a cleared cache: `cd apps/app && npx expo start --web --port 6001 --clear`

## Commands

| Command | What it does |
| --- | --- |
| `pnpm build` | Builds the shared packages and the API |
| `pnpm typecheck` | Type-checks every package |
| `pnpm test` | Runs every package's tests (the API's run against `rahasya_test`) |
| `pnpm lint` | ESLint across the repository |
| `pnpm format` / `pnpm format:check` | Formats with Prettier / checks formatting, as CI does |
| `pnpm --filter @rahasya/api smoke` | Runs 20 live checks against the running API |
| `pnpm --filter @rahasya/api db:migrate --name <change>` | Creates a database migration |
| `pnpm --filter @rahasya/api admin` | Server commands: `setup-super-admin`, `break-glass` (run `pnpm build` first) |
| `pnpm --filter @rahasya/app build:web` | Exports the web app to `apps/app/dist` |
| `pnpm --filter @rahasya/admin dev` | Runs the admin console on port 3001 |
| `pnpm --filter @rahasya/crypto recovery-keys` | Makes the organisation's emergency-recovery key pair (run it on an offline computer) |
| `docker compose exec db psql -U rahasya -d rahasya` | Opens psql on the local database |

## Android builds

Android builds run in the cloud on EAS Build, so Android Studio isn't needed. In `apps/app`, run `npx eas-cli@latest login` and `npx eas-cli@latest init` once, then:

```bash
npx eas-cli@latest build --platform android --profile preview
```

| Profile | Points at |
| --- | --- |
| `development` | Metro on your computer, with live reload; the API address comes from `apps/app/.env` |
| `preview` | The staging API |
| `production` | The production API |

The app uses native libsodium and a native slider, so a phone needs a development build rather than Expo Go. Rebuild it after a native package is added.

## Deployment

The API runs on Render, the database on Neon, and the web app and the admin console on Vercel; Android builds come from EAS. Pushes to `main` deploy to staging and pushes to `release` deploy to production. GitHub Actions runs lint, format check, build, type check and tests on every push, security scans (CodeQL, Semgrep, dependency audit) on every push and weekly, and a nightly encrypted database backup. Setup, releases, backups and rollbacks are in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

> [!NOTE]
> Rahasya isn't deployed yet; everything above runs locally today.

## Roadmap

- [x] API with end-to-end tests for every endpoint
- [x] Account, vault, entry, edit, Trash and Settings screens
- [x] Three themes and the full animation library
- [x] Groups and labels, password generator, security health
- [x] Auto-lock when idle and in the background
- [x] Three-pane desktop layout with keyboard shortcuts
- [x] Admin console with Google sign-in, and emergency recovery end to end
- [ ] Screenshot blocking and app-switcher hiding on Android; marking copied passwords sensitive
- [ ] Fingerprint unlock, and the "ask before revealing" setting
- [ ] Emails: recovery requests, admin actions on an account, changes to admins
- [ ] Offline edit queue
- [ ] Analytics (Mixpanel, through the API's allowlist relay)
- [ ] Deployment to staging and production

## Conventions

- **Secrets stay in `packages/crypto`:** plaintext secrets, master passwords and keys are never logged, sent or stored unencrypted.
- **Numbers live only in `packages/config`:** import a rule; never hard-code it.
- **Test first:** write a failing test, then the code.
- **Comments explain purpose:** say what code does for the user and why, not what the next line already says.
- **Database changes:** one migration per feature, backward compatible for one release.
- **Web accessibility:** use `aria-*` props (`aria-selected`, `aria-checked`, `aria-valuenow`), never `accessibilityState` or `accessibilityValue`, which the web silently drops.

## Decisions that differ from the spec

The spec is the source of truth; these are the owner's decisions where the build departs from it or fills a gap. Each is marked `TODO(spec)` in the code.

| Area | Spec | Built |
| --- | --- | --- |
| Whole product (version 2, 1 Dec 2026) | Synced vault: API, web app, admin console, accounts | **Offline-only Android app**: vault on the phone, fingerprint unlock, encrypted backup files; the PRD (version 2) leads until the spec is rewritten. See [`docs/ARTIFACTS.md`](docs/ARTIFACTS.md) |
| Vault storage on the phone (version 2) | `expo-sqlite` rows of ciphertext | **One encrypted document per account in AsyncStorage** (SQLite-backed on Android, localStorage in a browser, already installed). Entries, group and label names stay sealed with the vault key exactly as before; switch to `expo-sqlite` rows if a vault grows past a few thousand entries |
| Removing the server side (version 2) | First phase: archive the server version and delete the API, web app and admin console | **On hold.** The vault already lives on the phone; sign-in and account screens still use the API until setup moves onto the phone |
| Admin sign-in | Password plus a hardware security key | **Google sign-in only.** Confirming a recovery or handing over the super admin role needs a Google sign-in from the last 2 minutes |
| Required fields | Name, username and password on a login | Only the name; any field can be removed and any added, on every kind of entry |
| Field suggestions | Bank entries only | Suggestions for every kind of entry, never repeating a kind of field or one the entry already has |
| Emergency recovery, user side | Not in Settings | Settings → Emergency recovery: turn on or off, and cancel an admin's request |
| Removing admin security keys | Database changes stay backward compatible for one release | The old security-key table and two admin columns are deleted in one step: nothing was in production yet, so there is no release to roll back to |
| Organisation recovery key | Not said how the app trusts it | The app shows the key's check code; the user compares it with the one the organisation gave them before turning recovery on |
| Admin console sections | Includes Policies and Settings | Left out until those screens are specified |
| Dependency provenance check | — | `trustPolicy` is off for now (two legitimate packages lacked provenance); the one-week release delay stays on |


The full product and implementation spec is [`docs/SPEC.md`](docs/SPEC.md).
