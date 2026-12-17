# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Changed

- Gave the interface its own look, styled as field notes on warm paper with one rust accent. Headings use Bricolage Grotesque, text uses DM Sans, and figures use Red Hat Mono.
- Replaced the table under a stats strip with a ranked leaderboard. Each signal is a row with a wide inline bar and its mention count in large numerals, and the strongest signal comes first.
- Category filters and connection-state switching are now underline tabs with a thick accent underline.
- Moved the selected signal and the numbered build order into the right column, with the sample batch, export and new signal form below them.
- Replaced the stats strip with a short tally of skills, mentions and closed tasks beside the title, and turned the panels into open sections divided by rules.
- Rows on narrow screens stack the bar under the skill name, and every control stays at least 44px tall.
- The export section is now called Snapshot and holds both Export JSON and Import JSON. Exported files also list which sample batches were already imported, so importing the file back does not count a batch twice.

### Fixed

- The leaderboard table can now be focused and scrolled sideways with the keyboard on narrow screens.
- The accessibility tests pass with axe-core 4.14, whose label-in-name check needs a canvas that jsdom lacks. The jsdom tests now skip that rule, as they already skip color contrast, since both need a real browser.

### Added

- Edit signal and Delete signal in the selected signal panel. Editing changes the skill, category, evidence and project angle, keeps the mention count, and refuses a blank field or a skill another signal already tracks. Deleting asks first and then selects the signal with the most mentions.
- Rename and Delete on every build order task. Renaming happens in place and keeps the status; deleting asks first.
- A board with no signals left says how to add one, instead of suggesting a different search.
- Import JSON in the Snapshot section loads a file from Export JSON, or a hand-edited copy, and replaces the signals and build queue after a confirmation. A file that is not JSON, misses a field, uses an unknown category or status, repeats an id or skill, or holds more than 500 entries is refused with a message naming the first problem, and nothing changes.
- A test that checks every scrollable container is a labelled, focusable region.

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
