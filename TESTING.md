# KSAN OS 3: test summary

Automated browser tests (headless Chromium, Dec 8 2026) on a local static server,
desktop 1440×900 and mobile 390×844. Results: all passing, no page errors.
The only console messages were Google Fonts requests that the sandbox's network
blocked, which is expected offline.

| Area | What was checked | Result |
|---|---|---|
| Every app | All 35 apps open and close with no errors | ✓ |
| Tasks & Calendar | Add a task from the UI; it shows on the calendar and on the dock badge | ✓ |
| Reminders | A due reminder fires a notification while KSAN is open | ✓ |
| Finance | Add an expense from the UI; recurring bill posts once and only once | ✓ |
| Garage | Preset schedule; logging a service updates the odometer, plan status, Finance (linked to the car) and cost of ownership; targets stay locked until marked acquired | ✓ |
| Projects | Kanban add/move by keyboard; dependencies block completion until unblocked; progress and budget update | ✓ |
| File system | Write, read, rename, copy a folder, delete to Trash, restore, binary import to IndexedDB | ✓ |
| Archive | Zip make/read round trip; zip a folder from the UI and extract it | ✓ |
| Editor / Viewer | Ctrl+S saves; CSV table and Markdown render | ✓ |
| Terminal | Reads the shared file system; `task`, `fin`, `maint`, `lookup`, `backup`, `touch` (visible in Files) | ✓ |
| Search | Command palette and Start menu find records across apps | ✓ |
| Notifications | Do Not Disturb silences toasts but keeps them in the centre | ✓ |
| Settings | Dock position persists after reload; custom shortcut opens its app; saved window layout restores | ✓ |
| Backups | Snapshot → change → restore rolls data back; export with files → import in a fresh browser restores records and files | ✓ |
| Migration | Simulated v2 data (tasks, notes, eBank, garage savings, settings, files) is preserved, upgraded and snapshotted first | ✓ |
| Other apps | Calculator (scientific, SI suffixes), alarms, stopwatch, contacts with email validation, habits, journal autosave, flashcards, System Monitor | ✓ |
| Regression | Sign-in, OS opens to the terminal, terminal tabs and F1 command list, demo page sandbox | ✓ |
| PWA / offline | Installable (no manifest errors); OS, garage, demo and sign-in pages load offline | ✓ |

### 3.1 additions

| Area | What was checked | Result |
|---|---|---|
| Chess rules | Move-generation counts match the standard reference values for 4 test positions to depth 3–4 (e.g. 197,281 from the start position); FEN round trip | ✓ |
| Chess bot | Replies after a click move; drag-and-drop move; undo takes back a full turn; finds mate in one | ✓ |
| Chess by link | Link created after a move; friend opens it on chess.html without signing in; reply link continues the game | ✓ |
| Chess live | Two separate browsers connect peer-to-peer with invite/reply codes; moves travel both ways | ✓ |
| Arcade | Stack, 2048, Mines, Snake and Final Approach start and respond to input with no errors | ✓ |
| Regression | All 37 apps open; the 44 integration checks and 19 app checks above pass again on the minified build | ✓ |

Not covered by automation: real installs on iPhone/Android, screen-reader
walk-throughs, and storage-quota exhaustion on a full device.
