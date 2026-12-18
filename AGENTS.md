# Repository Guidelines

## Project Structure

WME Thailand Tambon displays Thai administrative boundaries in Waze Map Editor (WME). Edit `tambon.user.script.js` for the userscript built and tested by npm, not the older `script.user.js`.

- `geojson/` contains province boundary files. Match filenames and extensions exactly to the `PROVINCES` entries in the userscript.
- `scripts/` contains the build and release verification tools.
- `types/userscript-globals.d.ts` declares globals used by the userscript.
- `tests/` contains Vitest suites, boundary fixtures in `fixtures/`, and a jsdom-based WME harness in `helpers/`.

## Development and Build Commands

Run `npm ci` from the repository root to install locked dependencies. For manual testing, load the source through a userscript manager and open WME.

- `npm test` runs the userscript behavior suite. Use `npm run test:watch` while editing.
- `npm run verify:data` checks province mappings and fetches all 77 boundary files from GitHub Pages. It does **not** validate unpublished local data edits.
- `npm run check` runs syntax checks, ESLint, TypeScript checking without emitting files, and both test suites. It requires network access.
- `npm run build:userscript` generates the obfuscated `dist/tambon.user.js`. Do not edit it directly.
- `npm run release:check` also verifies reproducible builds, unchanged metadata, and behavior of the built script.

## Coding Style and Naming

Use four-space indentation, double-quoted strings, and semicolons. Use `camelCase` for functions and variables and `UPPER_SNAKE_CASE` for constants such as `DATA_BASE_URL`. Keep the metadata header on the first line and the userscript body inside its strict-mode wrapper.

## Testing Guidelines

Name Vitest files `*.test.js`. Add behavior regressions to `tests/tambon.user.script.test.js` using `createUserscriptHarness` and small fixtures. For intentional data changes, review the ordered mapping checksum and geometry counts in `tests/data-integrity.test.js` before updating expectations.

## Commits and Pull Requests

Use a short imperative subject, following examples such as `feat: add outline controls and province search`. Common prefixes include `feat:`, `test:`, and `refactor:`.

Describe the behavior change, link related issues, and report checks run. Include before-and-after WME screenshots for visible map or control changes.
