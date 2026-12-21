# Workspace Rules

## Testing Before Commits
- Always run `npm test` after making code changes and before committing.
- `npm test` runs Vitest in single-run mode (`vitest run`) with strict per-test, hook, and teardown timeouts. Treat any hung or timed-out test as a failure and investigate before committing.
- **9-Second Sanity Check & Test Tiering**:
  - Watch the total runtime of `npm test`. If `npm test` takes longer than **9 seconds**, automatically trigger a review and update/optimization of the tests (and/or the code paths they exercise).
  - If needed to keep `npm test` consistently under 9 seconds without reducing coverage, separate tests into two tiers:
    1. **Default / Fast Suite (`npm test`)**: Engine, logic, scenario and replay tests in plain Node, with no GUI (`tests/*.test.js`), run on every routine change before committing (`< 9s`).
    2. **Extended Regression / Smoke / System Suite (`npm run test:full` and `npm run test:e2e`)**: Everything that mounts React (`tests/*.full.test.jsx`), slower heavy regression and multi-seed fuzzing (`tests/*.full.test.js`), and headless browser E2E/system tests — run for major or risky changes, new milestones/versions, or when a bug is reported or suspected.
  - `npm test` does not render anything. After changing components, hooks or other View code, also run the UI tests: `npx vitest run --project ui`.
  - Name a new test file `*.test.js` if it is fast and needs no DOM, `*.full.test.js` if it is slow, and `*.full.test.jsx` if it mounts React.

## Automatic Git Commit and Push
- After completing file changes for any user request and verifying that tests pass, automatically stage (`git add -A`) and commit (`git commit`) all changes with a clear, descriptive commit message without waiting for the user to ask.
- Immediately after committing, automatically push (`git push`) the commit to the remote repository (`origin`), since this is a solo-developer repository.
