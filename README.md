# SignalDesk

[![CI](https://github.com/Taan1el/jobpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/Taan1el/jobpulse/actions/workflows/ci.yml)
[![Pages](https://github.com/Taan1el/jobpulse/actions/workflows/pages.yml/badge.svg)](https://github.com/Taan1el/jobpulse/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

SignalDesk is a weighted ranking tool for your own notes. You record the topics, requests, issues and ideas that keep coming up, each with its evidence. SignalDesk ranks them by mentions, weight and recency, shows the arithmetic behind every rank, and turns the top ones into an ordered task queue. It ranks what you enter; it does not collect anything for you. Everything runs in your browser, and your data never leaves it.

The interface reads like a page of field notes. A large ranked leaderboard sits on the left: each signal is a row with a wide inline bar and its score in big numerals, with the arithmetic beneath its name, and categories are filtered with underline tabs. The right column holds the selected signal and the numbered build order. Headings are set in Bricolage Grotesque, text in DM Sans and figures in Red Hat Mono, on a warm paper background with a single rust accent.

**Live demo:** [taan1el.github.io/jobpulse](https://taan1el.github.io/jobpulse/). The page opens on sample data. Switch to Your workspace to use your own. There is no backend and no account: the page works offline once it has loaded, and your data stays on your device.

![SignalDesk dashboard at 1440px wide](docs/screenshots/signaldesk-desktop.png)

A short walkthrough of each part of the app is in [docs/demo.md](docs/demo.md).

## Features

- **Weighted ranking**: a ranked leaderboard with inline bars. Each signal scores `mentions x weight x recency`, and the arithmetic is printed on its row, for example `12 mentions x weight 1.5 x recency 0.8 = 14.4`. Ties go to the signal with more mentions, then to the name.
- **Your own categories and weights**: the Scoring section lists your categories, each with a weight above 0. A signal can also carry its own weight, which replaces its category's. Renaming a category renames it on every signal; a category that signals use cannot be removed.
- **Recency**: set a half-life in days and a mention counts half as much after that long. It is optional. Signals without a date, and every signal while recency is off, keep a recency of 1. Adding a mention records today as the latest mention.
- **Selected signal detail**: click a signal to see its evidence, next step, source, latest mention and a sentence on where its weight and recency came from. Edit signal and Delete signal change it after a confirmation where data would be lost.
- **Build order**: Queue top signals adds one task per top-ranked signal, in rank order, titled by its next step. Tasks move from Next to In progress to Done, can be reopened, renamed in place or deleted.
- **CSV import with merge**: see below.
- **Exports**: Export ranking CSV writes the ranked list with the weights, recency, score and formula; Export workspace writes everything as JSON, and Import workspace file reads it back.
- **Sample data**: Sample data mode keeps a small demo, including reference sets, in memory only. Reset sample data restores it and never touches your workspace.
- **Offline**: the Pages build installs a service worker. It shows A new version is ready, with a Reload button, when an update is waiting, and never reloads by itself.

## Use it with your own data

**What to import.** Pick Your workspace, then Import CSV. The file needs a header row with `name,category,mentions,evidence`; `source`, `date` (YYYY-MM-DD) and `weight` are optional, columns can come in any order, and other columns are ignored and listed. A byte order mark, CRLF line ends, quoted cells and line breaks inside quotes are fine. A cell that starts with an apostrophe before `=`, `+`, `-` or `@` loses that apostrophe, which is how Export ranking CSV keeps a spreadsheet from running a name as a formula.

```csv
name,category,mentions,evidence,source,date,weight
Slow export,Issue,12,"Two tickets, one call",Support inbox,2026-12-08,
Dark mode,Request,5,Asked in three chats,Chat export,2026-12-14,2
```

A few bad rows are skipped and listed with their line numbers in the file. If half the rows or more are bad, or the header is wrong, nothing is read. Before anything changes you see a preview: how many rows are new, how many update a signal with the same name (ignoring case), and how many leave it unchanged. Merging replaces mentions, category and evidence on a match, replaces source, date and weight only when the row has a value, keeps your next step, and never removes a signal. Categories that are new to the workspace are added with weight 1.

**What you get.** A ranking with its formula on every row, an editable weight per category, an optional half-life, and a build order made from the top signals. Export ranking CSV downloads the list, and Export workspace downloads a JSON file that Import workspace file loads again. Files from earlier versions, with `skill` and `projectAngle` fields, load too and are converted.

**What stays on your machine.** The workspace is saved in this browser's IndexedDB. Nothing is uploaded, and the Pages build allows no requests to other sites (its Content-Security-Policy permits only its own files, and blocks plugins and changes to the base address). Changes made in one tab show up in other open tabs, and a tab that would overwrite a newer save is refused and shows the newer version. Clear workspace removes the saved data. Browsers can clear site data, so the page keeps a backup reminder visible until you export a file. After the first save that works it also asks the browser to keep the workspace when storage runs low, and says in the workspace bar whether the browser agreed. If a save fails because the browser has no room left, the page says so, keeps your changes on screen and tells you to export a backup file and free space.

**What this is not.** SignalDesk ranks what you enter. It does not read your mail, chats or tickets, it does not fetch anything, and it does not decide what matters: the weights are yours.

## Getting started

Requires Node.js 22.12 or newer (CI runs Node 24). No environment variables are needed.

```bash
npm install
npm run dev
```

This starts the Vite dev server at `http://localhost:5173`. There is nothing else to configure: no API, no database, no accounts.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm test` | Run the test suite once |
| `npm run lint` | Run oxlint |
| `npm run build` | Type-check and build for production |
| `npm run build:pages` | Type-check and build the offline-capable static site for GitHub Pages (base path `/jobpulse/`) |
| `npm run preview` | Serve the production build |
| `npm run screenshots` | Capture desktop and mobile screenshots into `docs/screenshots/` |

`npm run screenshots` needs Playwright's Chromium. Install it once with `npx playwright install chromium`. Set `SCREENSHOT_PORT` to pin the throwaway server the script starts to a specific port instead of the next free one.

## How it works

- **State**: every change goes through a typed reducer ([src/state/signalDeskReducer.ts](src/state/signalDeskReducer.ts)) with one action per user intent. It is a pure function with its own unit tests.
- **Scoring**: [src/state/scoring.ts](src/state/scoring.ts) computes the score and the formula text from one place. Weights, recency and scores are rounded to two decimals, so the numbers shown always multiply out to the score shown.
- **Migration and validation**: [src/state/migrate.ts](src/state/migrate.ts) checks saved data and imported files, converts version 1 data (`skill`, `projectAngle`, four fixed categories) and names the first problem as a path with the expected value, for example `signals[2].mentions: expected a whole number of at least 1, found 0`.
- **CSV and merge**: [src/local/csv.ts](src/local/csv.ts) tokenizes and validates CSV text; [src/state/merge.ts](src/state/merge.ts) builds the preview and applies it.
- **Workspace store**: [src/local/store.ts](src/local/store.ts) keeps the sample data in memory and the workspace in IndexedDB ([src/local/workspace.ts](src/local/workspace.ts)), with revision-checked writes, a BroadcastChannel to follow other tabs, and a one-time move of the old `localStorage` copy into the workspace.
- **Offline and security**: [localBuild.ts](localBuild.ts) adds, for the Pages build only, the Content-Security-Policy, a manifest, icons and a versioned service worker that fetches the page from the network first and falls back to its cache.
- **Components**: presentational components live in [src/components](src/components). The signal form owns its field state and validation and passes a clean `NewSignal` up to the app.
- **Accessibility**: semantic landmarks, lists, and fieldsets; labelled controls; visible focus styles; dialogs that move focus in, keep it inside and give it back; status messages through live regions; form errors linked with `aria-describedby`, plus a "There is a problem" summary that takes focus on a failed save and links to each field; focus that returns to a named control when the one you used goes away; keyboard focus that scrolls clear of the floating status message; reduced-motion support. axe-core runs in the test suite through vitest-axe (color contrast and the label-in-name rule need a real browser, so the jsdom tests skip those two), and oxlint's jsx-a11y rules run in CI.

```mermaid
flowchart LR
  UI["Components dispatch an action"] --> Store["workspace store"]
  Store --> Reducer["signalDeskReducer"]
  Reducer -->|next state| UI
  Store -->|workspace only| DB[("IndexedDB")]
  Sample["Sample data"] -.->|in memory| Store
```

### Project structure

```text
shared/signaldesk.ts       Domain types, sample data and default categories
localBuild.ts              Pages build: policy, manifest, icons, service worker
src/App.tsx                Page layout, derived values, and event handlers
src/components/            Presentational components, dialogs, forms and panels
src/local/                 Workspace store, IndexedDB, CSV, exports, offline layer
src/state/                 Reducer, scoring, merge, migration, snapshot import
src/utils/                 Count formatting and the dialog and error summary focus helpers
src/styles/tokens.css      Design tokens (color, type, radius)
src/test/                  Test setup, axe helper and the app render helper
scripts/                   Screenshot capture
docs/                      Walkthrough and screenshots
```

## Testing

Vitest and React Testing Library cover user-facing behavior: filtering, search, sorting, form validation, editing and deleting, the build order and queuing the top signals, the scoring panel, CSV import with its preview and skipped rows, workspace and sample modes, backup reminders, the move from old `localStorage` data, a workspace that cannot be read, and exports. Unit tests pin the score formula, the CSV tokenizer and validation, the merge preview, the migration of old field names and saved data, the store and its handling of other tabs, and the built Pages files (policy, manifest, precache list and the service worker's request strategy). vitest-axe checks the main screen states and every new dialog and panel; fake-indexeddb stands in for the browser database.

```bash
npm test
```

Run `npm run lint` for static checks (oxlint, including jsx-a11y rules).

## Deployment

### GitHub Pages

`npm run build:pages` builds the static site with the `/jobpulse/` base path into `dist/`, with the Content-Security-Policy, manifest, icons and service worker. The `pages.yml` workflow builds on every push to `master` and deploys once the repository is public. There is no server-side piece to deploy: the build is the whole app.

To check the build locally under its subpath:

```bash
npm run build:pages
npx vite preview --mode pages --port 4173
# open http://localhost:4173/jobpulse/
```

## Design notes and limitations

- Your workspace lives in IndexedDB on one device and one browser profile. There is no sync, no accounts, and no server. Browsers can clear site data; export a file to keep a copy.
- A workspace holds at most 500 signals and 500 tasks, and a CSV or JSON file can be at most 1 MB.
- The reference sets, signals and tasks of the sample data are fictional and exist only to show the interface.
- Scores are only as good as the mentions you record. Weights and half-life are your own judgment, not a measurement.

## Roadmap

- Let users add and edit reference sets instead of starting from the sample set.
- Extract the reusable UI pieces into a separate component library.
- Undo for a deleted signal or task, instead of only a confirmation before it.

## License

MIT, see [LICENSE](LICENSE).
