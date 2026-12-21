# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.1] - 2026-12-21

### Added

- A line in the workspace bar that says whether the browser agreed to keep the saved workspace when storage runs low. The page asks once, after the first save that works, and shows nothing in a browser that cannot be asked.
- A "There is a problem" summary on the new signal, edit signal and scoring forms. It takes focus after a failed save, lists each problem as a link to its field and keeps what was typed.

### Changed

- Form errors say what went wrong and how to fix it. Queue top signals now explains a count outside 1 to 10 instead of doing nothing.
- A save that fails because the browser is full tells you to export a backup file and free space, and the message goes away after the next save that works. Other failed saves give the browser's reason and say the changes are still on screen.
- The message shown while another tab blocks a storage upgrade says to close the other SignalDesk tabs and reload.

### Fixed

- Focus goes to the Data source control, not the page body, after Clear workspace, Export a backup file or Dismiss removes the button you used.
- Keyboard focus scrolls controls clear of the floating status message at the bottom of the window.

### Security

- The Pages Content-Security-Policy now sets `object-src` and `base-uri` to `'none'`.

## [1.1.0] - 2026-12-18

### Added

- Ranking by weighted evidence. Each signal scores mentions x weight x recency, and its row shows the arithmetic, for example `12 mentions x weight 1.5 x recency 0.8 = 14.4`. The selected signal says where its weight and recency came from.
- A Scoring section for your own categories and weights, an optional recency half-life in days, and a weight that can be set on a single signal. Renaming a category renames it on every signal.
- Import CSV with a merge preview. The file needs `name,category,mentions,evidence` and may add `source`, `date` and `weight`. A byte order mark, CRLF line ends, quoted cells and line breaks inside quotes are read. A minority of bad rows is skipped and listed with its real line numbers, a bad header or a mostly bad file is refused, and the dialog states how many rows are new, updated by name and unchanged before anything is merged.
- Export ranking CSV, which Import CSV reads back, and Export workspace, which writes signals, tasks and scoring settings as JSON for Import workspace file.
- Queue top signals, which adds one task per top-ranked signal in rank order and skips signals that already have an open task.
- Sample data and Your workspace modes. The sample data stays in memory and resets on request; the workspace is saved in IndexedDB with a versioned schema, writes checked against the saved revision, and other open tabs followed. An unreadable saved workspace is explained and can be cleared.
- A one-time move of the signals saved by earlier versions in `localStorage` into the workspace.
- A line that data stays in this browser, a backup reminder after changes, and one sentence on what the tool is not: it ranks what you enter and does not collect anything for you.
- An offline service worker for the Pages build, a manifest and icons, a Content-Security-Policy that allows only the site's own files, and a notice that says A new version is ready with a Reload button and never reloads by itself.
- Files and saved data from earlier versions, with `skill` and `projectAngle` fields and four fixed categories, load and are converted. Imports name the file, the path of the first problem and the expected value.
- Edit signal and Delete signal in the selected signal panel. Editing changes the name, category, evidence and next step, keeps the mention count, and refuses a blank field or a name another signal already tracks. Deleting asks first and then selects the top-ranked signal.
- Rename and Delete on every build order task. Renaming happens in place and keeps the status; deleting asks first.
- A board with no signals left says how to add one, instead of suggesting a different search.
- A test that checks every scrollable container is a labelled, focusable region.

### Changed

- SignalDesk is now a general ranking tool for your own notes. Signals have a name, a category, evidence and an optional next step instead of a skill and a required project angle, and the sample reference sets use the neutral fields source, context and relevance (High, Medium or Low).
- The reference sets appear only with the sample data.
- Snapshot files now carry a version and the scoring settings. The old Export JSON and Import JSON buttons became Export workspace and Import workspace file, which always act on your workspace.
- Imports replace a saved workspace only after a confirmation that says what will be replaced.
- Downloads keep their object URL alive for ten seconds after the click, so large files finish starting.
- Gave the interface its own look, styled as field notes on warm paper with one rust accent. Headings use Bricolage Grotesque, text uses DM Sans, and figures use Red Hat Mono.
- Replaced the table under a stats strip with a ranked leaderboard. Each signal is a row with a wide inline bar and its score in large numerals, and the strongest signal comes first.
- Category filters are now underline tabs with a thick accent underline.
- Moved the selected signal and the numbered build order into the right column, with the data actions and the new signal form below them.
- Replaced the stats strip with a short tally of signals, mentions and closed tasks beside the title, and turned the panels into open sections divided by rules.
- Rows on narrow screens stack the bar under the signal name, and every control stays at least 44px tall.

### Removed

- The Connection states panel. It made no request and only showed made-up Ready, Loading, Empty and Error messages.
- The built-in sample batch import, replaced by Import CSV.

### Fixed

- The leaderboard table can now be focused and scrolled sideways with the keyboard on narrow screens.
- The accessibility tests pass with axe-core 4.14, whose label-in-name check needs a canvas that jsdom lacks. The jsdom tests now skip that rule, as they already skip color contrast, since both need a real browser.

## [1.0.0] - 2026-09-13

### Added

- Technical signal tracker: filter by category, search skills and evidence, sort by mentions or name, and add a mention when a skill comes up again.
- Reference profile matrix rating how well tracked skills cover four sample product profiles.
- Build queue where tasks move from Next to In progress to Done and can be reopened.
- Sample connection states (Ready, Loading, Empty, Error) that show how the dashboard would present a remote source, without making any network request.
- Sample batch import that merges three sample requirements once per reset.
- Export of the current signals and build queue as a JSON snapshot.
- Reset control that restores the sample data.
- Persistence to `localStorage`, with validation on load so malformed or outdated saved data falls back to the sample data instead of crashing the page.
- GitHub Pages build (`npm run build:pages`) with a base path for `https://taan1el.github.io/jobpulse/`, plus a `pages.yml` workflow.
- Accessibility coverage: semantic landmarks, labelled form controls, visible focus styles, a persistent live region for status messages, and axe-core checks in the test suite.
- MIT license and package metadata for the 1.0.0 release.

### Fixed

- Header line height so the descender in "SignalDesk" no longer overlaps the subtitle.
- Stale documentation screenshots, regenerated against the current UI and copy.
