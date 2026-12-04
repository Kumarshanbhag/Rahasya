# Rahasya: project artifacts

Last updated: 2 December 2026

Rahasya is now an **offline Android password manager** (version 2): no server, no account, fingerprint unlock, and encrypted backups to move the vault between phones; its only network use is anonymous usage analytics. The status column says which artifacts match version 2 and which still describe the earlier server design.

## Documents

| Artifact | What it holds | Status |
| --- | --- | --- |
| [PRD](https://claude.ai/artifact/2XA2w7ri7j2EVRv9AD8DvB) | Requirements FR-01 to FR-48 (FR-48: analytics, section 12), scope, metrics, phases R0 to R5, risks; section 11 lists what changed in version 2 | **Current (version 2)** |
| [Implementation spec for Claude Code](https://claude.ai/code/artifact/6461fb87-43b2-4f4f-b4d7-74b06650a085) | Tokens, components, motion, every screen, encryption, API and tasks | Outdated: describes the server design; needs the offline update |
| [Design document](https://claude.ai/code/artifact/fc742efa-8030-471e-8326-dd9c828c72ab) | Themes, tokens, screens, animations (section 10), desktop (11), admin (12) | Partly outdated: sections 11 and 12 no longer apply |
| [Build plan](https://claude.ai/code/artifact/4a891b3c-020d-4fde-8d4c-28771d0276f2) | Architecture, encryption, sprints, testing, risks | Outdated: describes the server design; needs the offline update |
| [Production setup plan](https://claude.ai/code/artifact/9de669e4-648e-4a48-b122-949109b34d97) | Render, Neon, Vercel and EAS deployment | Retired: no server in version 2 (only the EAS and APK release steps still apply) |

## Designs

| Artifact | What it holds | Status |
| --- | --- | --- |
| [Rahasya screens (canvas)](https://claude.ai/artifact/QgvBxcyArdcvGHwvrYktcG) | All screens in three themes (D9 Glass wallet, D10 Daylight, D14 Holographic) | **Current:** the "Offline v2 · Android" page and the phone screens S1 to S11; the desktop and admin pages are superseded |
| [Motion library](https://claude.ai/artifact/WjzKDR2Syfb3zcNvdzGJXd) | All 13 approved animations, playing live | **Current** for the phone animations; the web and admin sections are superseded |

### Offline v2 screens (canvas page "Offline v2 · Android")

| Flow | Screens |
| --- | --- |
| 1 · Set up a new vault | O1 Welcome · O2 Create master password · O3 Recovery key · O4 Check the recovery key · O5 Turn on fingerprint · O6 First backup |
| 2 · Every day | O7 Unlock · O8 Settings |
| 3 · Back up and keep phones in step | O9 Backup and restore · O10 Export, confirm with fingerprint · O11 Backup saved and checked · O12 Update from backup (merge) |
| 4 · Restore on a new phone | O13 Check the backup file · O14 Unlock with master password · O15 Use the recovery key · O16 Vault restored |
| 5 · Security | O17 Change master password |

Screens from version 1 that still apply: S1 to S11 on the "Final · Rahasya" page (home, group drawer, entry detail, add entry, generator, security health, edit entry, add field, save changes). Splash SP14 also still applies.

## Where the code is

Phases R0 to R4 are built in this repository: the server side is removed (archived at the git tag `v0-server-sync`), the vault lives encrypted on the phone, and setup, fingerprint unlock, the recovery key, backups (export, restore, merge, reminders) and the device protections are in place. R5, the signed release and threat model, is next. The gaps left open are marked `TODO(spec)` in the code and listed in the README.

## Next steps

- Update the implementation spec, design document and build plan to the offline design, so Claude Code builds from documents that match the PRD.
- Open questions in the PRD: start date and weekly hours; whether "wipe after 10 failures" ships in version 1; GitHub Releases only, or also the Play Store.
