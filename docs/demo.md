# SignalDesk Walkthrough

A short tour of the app.

## 1. Workspace bar

The bar at the top picks the data source. **Sample data** is a small demo kept
in memory; **Your workspace** is saved in this browser. One line stays visible
at all times: your data stays in this browser, and SignalDesk ranks what you
enter without collecting anything for you. In the workspace, a reminder offers
an export after every change until you export a file. Clear workspace removes
the saved data after a confirmation, and Reset sample data restores the demo
without touching the workspace.

## 2. Header and totals

The header names the product and its purpose in one sentence. Beside it, a
short tally counts signals, mentions, and closed tasks.

## 3. Signals

- Filter by category with the underline tabs, search names, categories,
  evidence and sources, or sort by score, mentions or name. The count above
  the table updates as the filters change.
- The table lists the highest score first by default. Each row shows its
  overall rank, a bar for its share of the top score, the score in large
  numerals and the arithmetic beneath the name, such as
  `12 mentions x weight 1.5 x recency 0.8 = 14.4`.
- Click a name to select it; its full record appears in the side column,
  including a sentence on where its weight and recency came from.
- Add a mention with the row's button. It records today as the latest mention.

## 4. Scoring

The Scoring section lists your categories with their weights and an optional
recency half-life in days. Rename a category to rename it on every signal, add
categories, and change weights. A category that signals use cannot be removed.
Errors name the field and move focus to it. Saving updates every score at once.

## 5. Reference sets (sample data only)

Four sample sets of needs are listed as a dense list. A relevance label (High,
Medium or Low) and a note on each row show how well the tracked signals cover
that set. Your workspace does not show them.

## 6. Selected signal and build order

The side column shows the selected signal and the build order below it. Each
task shows its status and a button for the next step: Start, Complete, or
Reopen. Queue top signals adds one task per top-ranked signal, in rank order,
titled by its next step; a signal that already has an open task is skipped.

- **Edit signal** turns the selected signal into a form with its name,
  category, evidence and optional next step. The mention count stays as it is.
  A name another signal already tracks is refused; changing only the case of
  its own name is fine.
- **Delete signal** asks first, then selects the top-ranked signal. Delete
  every signal and the board says how to add one again.
- **Rename** opens the task title in place; **Delete** removes the task after
  a confirmation. Both keep the other tasks and their status.

## 7. Import and export

- **Import CSV** takes a file with `name,category,mentions,evidence` and
  optional `source`, `date` and `weight` columns. A dialog shows how many rows
  are new, updated by name and unchanged, lists skipped rows with their line
  numbers, and merges only when you confirm. It always merges into your
  workspace, never into the sample data.
- **Import workspace file** loads a file from Export workspace, or a file from
  an earlier version, and replaces the workspace after a confirmation that
  states what will be replaced. A file with a problem is refused with the file
  name, the path of the first bad entry and what was expected there.
- **Export ranking CSV** downloads the ranked list with weights, recency,
  score and formula. Import CSV reads it back.
- **Export workspace** downloads signals, tasks and scoring settings as JSON.

## 8. Add a signal

Submit the form empty, or with a name that is already tracked, to see the
inline errors. Focus moves to the first field that needs attention. The next
step is optional.

## 9. Updates and offline use

The Pages build works offline after the first visit. When a new version is
installed, a quiet notice says A new version is ready and offers Reload. The
page never reloads on its own, so nothing you are typing is lost.

## Screenshots

### Desktop (1440px)

![SignalDesk desktop layout](./screenshots/signaldesk-desktop.png)

### Mobile (390px)

![SignalDesk mobile layout](./screenshots/signaldesk-mobile.png)

Regenerate them with `npm run screenshots` after installing Playwright's Chromium once with `npx playwright install chromium`.
