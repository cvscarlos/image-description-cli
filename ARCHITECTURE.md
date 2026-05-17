# Architecture

The image-description-cli is a three-phase pipeline that turns a folder of source photos into a reviewable HTML report of AI-generated metadata. Only one phase invokes an AI; the surrounding phases are deterministic file I/O. The AI invocation runs as a shell script the user executes by hand, so the AI CLI inherits exactly the environment, aliases, and credentials of the user's terminal — never the environment a Node subprocess would have built up.

## Pipeline phases

The CLI exposes four user-facing commands plus one user-driven shell step:

- `process` — produce JPG proxies, extract EXIF, geocode, write `metadata.jsonl`.
- `create-script` — read `metadata.jsonl`, write per-image prompts, emit a resumable bash script.
- *(shell step)* — user runs the emitted `run-ai-describe.sh`; the AI CLI fills one JSON file per image.
- `parse-ai-results` — parse the JSON outputs, merge into `metadata.jsonl`, render `preview.html`.
- `doctor` — diagnostic helper; not part of the pipeline. Verifies tools, the Google Maps key, and that the configured AI CLI is on `PATH` before a batch run.

Each phase reads only files written by an earlier phase and writes only files consumed by a later phase. There is no shared in-memory state between phases.

## Pipeline data flow

```
   ┌──────────────────────────────────────────────────────────────────┐
   │                                                                  │
   │   source images          (1)         metadata.jsonl              │
   │   ───────────────── ─────────────► ───────────────               │
   │                       process                                    │
   │                                                                  │
   │                                       │                          │
   │                                       │  (2)                     │
   │                                       ▼                          │
   │                                                                  │
   │                        prompts/*.txt + run-ai-describe.sh        │
   │                          + schema.json (codex)                   │
   │                                                                  │
   │                                       │                          │
   │                                       │  (3)                     │
   │                                       ▼                          │
   │                                                                  │
   │                        proxies/*.json    (AI stdout)             │
   │                                                                  │
   │                                       │                          │
   │                                       │  (4)                     │
   │                                       ▼                          │
   │                                                                  │
   │                        metadata.jsonl + preview.html             │
   │                                                                  │
   └──────────────────────────────────────────────────────────────────┘
```

(1) `process` scans `<inputDir>`, builds a JPG proxy per source image, extracts EXIF with `exiftool`, reverse-geocodes via Google Maps when a GPS fix is present, and records a `ProcessedImageRecord` per image into `metadata.jsonl`. Already-processed images are detected by content hash and skipped.

(2) `create-script` reads `metadata.jsonl`, builds a prompt per record into `prompts/<base>.txt`, and emits one line per record into `run-ai-describe.sh`. Records that already have a successfully parsed `description` produce no line. When `--ai codex` is selected, `create-script` also writes `schema.json` next to the script.

(3) The user runs `bash run-ai-describe.sh` in their terminal. Each line is a self-skipping AI invocation that pipes stdout to `proxies/<base>.json`. The CLI never spawns the AI.

(4) `parse-ai-results` walks the records, opens each `proxies/<base>.json`, parses it (with the same fenced-code / object-extraction fallbacks the prior in-process flow used), merges the parsed `ImageDescription` into the record, and rewrites both `metadata.jsonl` and `preview.html`.

## File contracts

Every artifact lives under `<outDir>/image-description-cli/`. The directory layout is the public contract between phases:

```
<outDir>/image-description-cli/
├── proxies/
│   ├── <base>.jpg                # process
│   └── <base>.json               # AI script (one per image)
├── prompts/
│   └── <base>.txt                # create-script
├── run-ai-describe.sh            # create-script
├── schema.json                   # create-script (codex only)
├── metadata.jsonl                # process + parse-ai-results
├── geocode-cache.json            # process
└── preview.html                  # parse-ai-results
```

Naming rules for the per-image filename root `<base>`:

- `<base>` is the source filename without its extension. `IMG_2215.heic` and `IMG_2215.HEIC` both map to `<base> = IMG_2215`.
- A single image is therefore addressed by exactly three sibling files: `proxies/<base>.jpg`, `prompts/<base>.txt`, `proxies/<base>.json`. Greppable, deletable as a unit.

The pair of files in `proxies/` (the JPG plus the JSON) is intentional: the AI's input and output sit next to each other on disk, and the HTML preview can reference the JPG by relative path from the same folder.

## `run-ai-describe.sh` structure

The emitted script is a flat bash file with one resumable line per image. The header sets a safe mode and `cd`s to its own directory so paths are relative:

```bash
#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")"

# 1/35 IMG_2215.heic
[ -s proxies/IMG_2215.json ] || gemini -p "$(cat prompts/IMG_2215.txt)" -y > proxies/IMG_2215.json

# 2/35 IMG_2231.heic
[ -s proxies/IMG_2231.json ] || gemini -p "$(cat prompts/IMG_2231.txt)" -y > proxies/IMG_2231.json
```

Each line has three responsibilities:

(1) **Skip if done.** `[ -s proxies/<base>.json ] ||` short-circuits when the output already exists and is non-empty. Re-running the script is therefore idempotent; failed runs can be resumed without further coordination from `create-script`.

(2) **Build the prompt at invocation time.** The prompt body lives in a separate file and is interpolated with `"$(cat prompts/<base>.txt)"`. The script itself never contains the prompt text. This keeps script lines short, makes prompts editable by hand for debugging, and prevents shell-quoting bugs in the emitted file.

(3) **Capture stdout.** The AI CLI writes JSON to stdout; the line redirects it to `proxies/<base>.json`. Stderr is not redirected — it flows to the user's terminal so failures are visible at run time. `set -uo pipefail` is deliberately set without `errexit` so the script keeps processing remaining images when one call fails.

## Per-AI command shapes

`create-script` emits a different command shape per `--ai` value. The argument logic is shared with the previous in-process flow.

| AI       | Emitted command template                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `codex`  | `codex exec --sandbox read-only --skip-git-repo-check --image proxies/<base>.jpg --output-schema schema.json "$(cat prompts/<base>.txt)" > proxies/<base>.json` |
| `gemini` | `gemini -p "$(cat prompts/<base>.txt)" -y > proxies/<base>.json`                                                                    |
| `claude` | `claude -p "$(cat prompts/<base>.txt)" > proxies/<base>.json`                                                                       |
| `copilot`| `copilot -p "$(cat prompts/<base>.txt)" --allow-all-tools --allow-all-paths -s --no-color --no-ask-user > proxies/<base>.json`      |

`--ai-model <id>` appends `--model <id>` to the line. The script always invokes the AI by its bare name (`gemini`, `codex`, …); the user's shell resolves it the same way it does in an interactive session.

Codex receives the image as a separate `--image` argument and constrains the response with `--output-schema schema.json`. Gemini and Claude reference the image inline via `@<path>` inside the prompt body. Copilot references the image by path text inside the prompt body.

## Prompts

Each `prompts/<base>.txt` is the full prompt for one image, assembled by `create-script`:

(1) The body of `UNSPLASH_GUIDE.md`, included verbatim.

(2) A facts block — date taken, camera, lens, geocoded city/region/country, nearby landmark — drawn from the matching record in `metadata.jsonl`. The block is prefixed with "Use these confirmed facts only — do not invent location or landmark details". Empty when no facts are available.

(3) The shoot context supplied via `--base-description` or `--base-description-file`. Optional.

(4) For Gemini, Claude, and Copilot, a trailing `Image to analyze: @<relative proxy path>` (path is relative to `<outDir>/image-description-cli/`, which is the script's cwd). Codex omits this because the image is passed via `--image`.

Storing the prompt on disk has one operational consequence worth naming: the user can edit one prompt file and re-execute its corresponding line in the script for targeted debugging without touching the Node code or the rest of the batch.

## `parse-ai-results` semantics

`parse-ai-results` is the only phase that interprets AI output. For each record in `metadata.jsonl`:

(1) **Missing output.** If `proxies/<base>.json` does not exist, the record's `description` and `descriptionError` stay as they were. The record is reported as `missing` in the run summary.

(2) **Empty output.** If the file exists but is empty (`stat.size == 0`), the record is marked with `descriptionError = "empty output"`. Reported as `failed`.

(3) **Unparseable output.** The file content is fed through the JSON parser. The parser accepts: raw JSON, ` ```json … ``` ` fences, and the first balanced `{ … }` substring. If none of those produce a valid `ImageDescription`, the record gets `descriptionError = "could not parse: …"` with the first 1500 chars of stdout as context. Reported as `failed`.

(4) **Valid output.** The parsed object replaces `record.description`, clears any prior `descriptionError`. Reported as `described`.

`parse-ai-results` writes `metadata.jsonl` and `preview.html` once, at the end. Exit code is always 0; failures are surfaced through the HTML and through the run summary, not through process state.

## Retry loop

```
   ┌─────────────────────────────────────────────────────────┐
   │                                                         │
   │   create-script  ─►  bash run-ai-describe.sh  ─►  parse-ai-results │
   │        ▲                                          │     │
   │        │   delete bad proxies/<base>.json         │     │
   │        └──────────────────────────────────────────┘     │
   │                                                         │
   └─────────────────────────────────────────────────────────┘
```

(1) `create-script` emits lines only for records without a successful `description`.

(2) `bash run-ai-describe.sh` skips images whose output JSON already exists.

(3) `parse-ai-results` records success or failure per file.

(4) To redo one image: delete its `proxies/<base>.json`. The next `create-script + bash + parse-ai-results` cycle will re-attempt that image and leave every other image untouched. The unit of retry is one file on disk.

## Code layout

Source under `src/`:

```
src/
├── cli.ts                       # commander wiring: process, create-script, parse-ai-results, doctor
├── commands/
│   ├── process.ts               # phase 1
│   ├── createScript.ts          # phase 2 (replaces describe.ts)
│   ├── parseAiResults.ts        # phase 4 (new)
│   └── doctor.ts                # diagnostic
├── services/
│   ├── basePrompt.ts            # prompt assembly, used by createScript
│   ├── aiCli.ts                 # per-AI argument shapes + bin resolution; no spawning
│   ├── geocode.ts               # used by process
│   ├── places.ts                # used by process
│   ├── env.ts                   # local .env loader
│   ├── preview.ts               # HTML renderer, used by parse-ai-results
│   └── progress.ts              # progress bar, used by process
├── utils/
│   └── tools.ts                 # commandExists, version probes
└── types.ts                     # ProcessedImageRecord, ProcessOptions, CreateScriptOptions, ParseAiResultsOptions, ...
```

`src/services/aiCli.ts` keeps the per-AI argument builders and the JSON parser, drops the spawn machinery. `parseJsonResponse` is reused by `parseAiResults.ts`.

## What's removed

The in-process AI machinery is deleted entirely:

- `runAiBin` and the surrounding `execa` plumbing in `src/services/aiCli.ts`.
- `resolveAiBin`, `ResolvedAiBin`, `--ai-bin`, and `*_BIN` environment overrides — the script invokes the AI by its bare name and the user's shell resolves it.
- `spawnEnv` and its `npm_*` env-var stripping.
- `extractAiCliError`, `NOISY_LINE_PATTERNS`, and the truncation helper.
- The `Promise.all` worker pool and incremental persist loop in `describe.ts`.
- The `--concurrency` flag on the describe-equivalent phase. Parallelism is the user's choice at script-run time (`bash`, `parallel`, manual `&`/`wait`).
- The live `preview.html` write during describe — `preview.html` is owned by `parse-ai-results` now and written once at the end.

## What's kept

- The argument shape of every AI CLI adapter (used as a string-builder by `create-script`).
- Codex schema-file generation (written once by `create-script`).
- The JSON parser with its fenced/object-extraction fallback (moved to `parse-ai-results`).
- `writePreview` in `src/services/preview.ts`.
- `process`, `doctor`, and their existing options.

## Types

```ts
interface CreateScriptOptions {
  ai: AiCliName;
  aiModel?: string;
  baseDescription?: string;
  baseDescriptionFile?: string;
  outDir?: string;
}

interface ParseAiResultsOptions {
  outDir?: string;
}
```

`ProcessedImageRecord`, `ImageDescription`, `ProcessOptions`, and `AiCliName` are unchanged.

## Errors and exit codes

| Phase           | Failure mode                              | Exit code | Surfaced where                                       |
| --------------- | ----------------------------------------- | --------- | ---------------------------------------------------- |
| `process`       | Missing tool, unreadable image, geocode error | 1     | stderr; `record.error` per image                     |
| `create-script` | Missing `metadata.jsonl`, unknown AI name | 1         | stderr                                               |
| `bash run-ai-describe.sh` | AI CLI fails on any image       | 0         | empty `proxies/<base>.json`; AI's own stderr to user |
| `parse-ai-results`       | Missing/empty/unparseable output          | 0         | `record.descriptionError`; `preview.html`            |

The pipeline degrades gracefully: failures in one image never block the others, and never cause a phase to abort.
