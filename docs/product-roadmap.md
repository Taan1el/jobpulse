# Product Roadmap

This note keeps SignalDesk's product direction close to the codebase so future changes stay focused.

## Current Product Focus

- Keep the app frontend-first and local-first: no server, no account, data stays in the browser.
- Keep every rank explainable: the formula on each row must multiply out to the score shown.
- Keep import and export lossless, with specific messages when a file is refused.
- Preserve strong tests, responsive polish, GitHub Actions checks, screenshots, and concise setup docs.

## Improvement Backlog

1. Capture fresh screenshots after visual changes.
2. Extract repeated controls into a small component library once patterns stabilize.
3. Undo for a deleted signal or task, instead of only a confirmation before it.
