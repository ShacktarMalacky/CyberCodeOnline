# CCO Contribution Lab

A lightweight local-first web tool for checking CyberCode Online dungeon contributions before opening a pull request. The browser validates JSON structure, room dimensions, tiles, closed borders, four doors, floor connectivity and duplicate layouts, then renders a visual map. Contribution JSON is parsed and checked in the browser; the app does not upload or persist it.

## Run locally

Requires Node.js 20 or newer. No npm dependencies are required.

```sh
npm start
```

Open http://localhost:10000. Paste a `structure-mask.json`-style object containing `rooms` and `bossRooms`, or a single room object with a `tiles` array. Use **Cargar ejemplo válido** to load four real room layouts from the repository's current structure mask. Press Ctrl+Enter / Cmd+Enter to validate from the editor.

Run tests with:

```sh
npm test
```

## Deploy on Render

The repository-root `render.yaml` configures a free Node web service with this folder as its root. In Render, create a new Blueprint and select this repository; Render reads the Blueprint and deploys the app. The included `server.js` serves the static app and honors Render's `PORT`. The UI is self-contained; fonts load from Google Fonts, with system-font fallback.

## Scope

The lore reviewer lets contributors choose a suggested repository folder, accepts existing uppercase or spaced Markdown names, safely previews basic Markdown, downloads the note locally, and copies its repository path. The destination is guidance only; the tool does not write to the repository or submit a pull request.

The tutorial comparator accepts an English Markdown tutorial and its translation. It reports differences in heading count/levels and image count as review hints; it does not compare heading words, decide whether content is missing semantically, or rate translation quality. A real English/Spanish dungeon tutorial pair is included as a regression fixture so changes to the detector can be checked against natural structural differences.

The mobile tips reviewer accepts a `tips.txt` file or pasted content. It counts non-empty, non-`//` lines as tips, treats duplicate tips, surrounding spaces and unbalanced square brackets as warnings, and flags non-printable control characters. These are conservative format checks, not translation or content-quality judgments; existing repository files contain duplicate tips and should not be treated as invalid based on duplicates alone.

The dungeon reviewer can also fetch the public `contribution/dungeon/layout/structure-mask.json` from this repository and compare each valid submitted room against existing rooms in the matching group. The current catalog contains 556 rooms and 167 boss rooms; counts update from the fetched file. In addition to exact duplicates, it shows the three closest catalog layouts by differing tile count as a non-blocking similarity hint, not an official quality threshold. Only that public reference is downloaded; the contributor's JSON stays in the browser and is never uploaded. This is a convenience check, not a submission or a guarantee that GitHub Actions will accept the contribution. The comparison requires an internet connection and GitHub's public raw-file service to be available.

The dungeon reviewer can generate a local Markdown review summary to copy into a pull request or issue, or download as a `.md` file. It includes counts, per-room observations, exact catalog matches and nearest-layout hints when available, but deliberately excludes submitted tile arrays and JSON. Editing the input invalidates the old report so contributors cannot accidentally share stale findings.

This is an unofficial contribution helper, not a game server and not an authoritative replacement for the repository's GitHub Actions validator. Its room checks mirror the current rules in `src/ValidateDungeons.ts`: 15×15 dimensions, allowed tiles, closed border, four doors, connected floor and the same layout key used for duplicate detection. Duplicate checks run independently in `rooms` and `bossRooms`, like the repository validator. Keep the browser tests aligned when those source rules change. JSON is pasted/uploaded by the contributor and validated locally; it is never sent to the server. A room is not saved, and no submission/PR is created.


The locale JSON reviewer loads the public English and selected locale files from `contribution/lang/` or accepts local files, compares nested `eng`/`trans` entries, checks keys and reference fields, warns about placeholders and list-length differences, and exports a local JSON report. It uses real extracted English/Spanish entries in regression fixtures. This is a preflight aid, not an authoritative CI gate; user-provided files remain in the browser.
