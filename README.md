# Image Description CLI

Prepare a folder of photos for AI captioning. The CLI:

1. Builds small JPG proxies.
2. Extracts EXIF/GPS.
3. Reverse‑geocodes and finds nearby landmarks (optional).
4. Emits a shell script you run yourself to invoke whichever local AI CLI you already have (`codex`, `gemini`, …) — no API keys required by this tool.
5. Parses the AI outputs into `metadata.jsonl` plus a reviewable `preview.html`.

The AI call runs in your own terminal, in your own shell, with your own aliases, env, and credentials. Node never spawns an AI subprocess.

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the pipeline contract and per-AI command shapes.

## Quick start

```bash
npm install

# 1. Build proxies, extract EXIF, geocode, find landmarks.
npm run dev -- process /path/to/images

# 2. Emit a shell script with one AI call per image.
npm run dev -- create-script /path/to/images \
  --ai gemini \
  --base-description "a sunny day at the zoo taking pictures of animals"

# 3. Run the script in your own shell.
bash /path/to/images/image-description-cli/run-ai-describe.sh
# If your AI CLI is wired through a shell alias / function / NVM setup,
# run it under an interactive shell so .zshrc/.bashrc is sourced:
#   zsh -i /path/to/images/image-description-cli/run-ai-describe.sh

# 4. Parse the per-image outputs into metadata + HTML.
#    Pass the same `outDir` value you used for `process` and `create-script`
#    — that's the parent of `image-description-cli/`, NOT the input image dir.
npm run dev -- parse-ai-results /path/to/images

# 5. Open the review page.
open /path/to/images/image-description-cli/preview.html
```

If `--out-dir` was passed to `process`, pass the same value as the positional argument to `create-script` and `parse-ai-results`. Without `--out-dir`, output lands under the OS temp directory (so the positional arg also defaults to OS temp). The positional argument is always **the parent of `image-description-cli/`** — the same path you gave to `--out-dir` — *not* the input image directory.

## Requirements

- Node.js 24+
- [ImageMagick](https://imagemagick.org/download/) (`magick`)
- [ExifTool](https://exiftool.org/) (`exiftool`)
- One local AI CLI: `codex` (default), `gemini`, `claude`, or `copilot`. The script invokes the bare name (`gemini`, etc.) in your shell, so anything that works when you type `gemini` in your terminal — alias, brew binary, wrapper script — will work here.

Run `npm run doctor` to verify what you have.

## Output

```
<out-dir>/image-description-cli/
├── proxies/
│   ├── <base>.jpg            # process
│   └── <base>.json           # written by the AI script (raw stdout)
├── prompts/
│   └── <base>.txt            # create-script
├── run-ai-describe.sh        # create-script
├── schema.json               # create-script (codex only)
├── metadata.jsonl            # process + parse-ai-results
├── geocode-cache.json        # process
└── preview.html              # parse-ai-results
```

`<base>` is the source filename without its extension, so `IMG_2215.heic` becomes the trio `proxies/IMG_2215.jpg`, `prompts/IMG_2215.txt`, `proxies/IMG_2215.json`.

## Commands

| Command                          | What it does                                                                                  |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| `process <inputDir>`             | Build proxies, extract EXIF, geocode, write `metadata.jsonl`.                                 |
| `create-script [outDir]`         | Read `metadata.jsonl`, write per‑image prompts, emit `run-ai-describe.sh`. No AI calls.       |
| *(you run the script yourself)*  | `bash <out-dir>/image-description-cli/run-ai-describe.sh` — fills `proxies/<base>.json`.       |
| `parse-ai-results [outDir]`      | Parse the AI outputs, merge into `metadata.jsonl`, render `preview.html`. Idempotent.         |
| `doctor`                         | Check tools, API keys, and AI CLI availability.                                               |

## `process` options

| Option                 | Default | Description                                                       |
| ---------------------- | ------- | ----------------------------------------------------------------- |
| `--out-dir <path>`     | OS temp | Parent folder. Output goes into `<path>/image-description-cli/`.  |
| `--long-edge <px>`     | `1600`  | Longest edge of the proxy JPG in pixels.                          |
| `--quality <1–100>`    | `70`    | JPG quality.                                                      |
| `--target-size <size>` | `100KB` | Target proxy size (e.g. `100KB`, `1MB`). Enforced by ImageMagick. |
| `--geocode-precision`  | `4`     | Decimal places used to round GPS before geocoding (cache key).    |
| `--concurrency <n>`    | `2`     | Number of images processed in parallel.                           |

## `create-script` options

| Option                           | Default   | Description                                                                                       |
| -------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `[outDir]` (positional)          | OS temp   | Parent of `image-description-cli/` from a previous `process` run.                                 |
| `--ai <cli>`                     | `codex`   | Which CLI the emitted script will call: `codex`, `gemini`, `claude`, `copilot`.                   |
| `--ai-model <id>`                | see below | Override the model. Pass `gpt-5`, `gemini-2.5-pro`, `claude-sonnet-4-6`, etc. for higher quality. |
| `--base-description <text>`      | —         | Shoot context appended to every prompt.                                                           |
| `--base-description-file <path>` | —         | Markdown file with shoot context. Mutually exclusive with `--base-description`.                   |

Per-AI defaults, picked for short tags + one-sentence descriptions on stock-photo workflows. Override with `--ai-model` when you want stronger output.

| CLI       | Default model         | Image flag                    | Schema enforcement       |
| --------- | --------------------- | ----------------------------- | ------------------------ |
| `codex`   | `gpt-5-mini`          | native `--image`              | native `--output-schema` |
| `gemini`  | `gemini-flash-latest` | `@<path>` reference in prompt | via prompt + parser      |
| `claude`  | `claude-haiku-4-5`    | `@<path>` reference in prompt | via prompt + parser      |
| `copilot` | CLI default           | file path mentioned in prompt | via prompt + parser      |

### Running the script with your shell's context

`bash run-ai-describe.sh` launches a fresh, non-interactive bash. It inherits exported env vars and `PATH`, but **not** your shell aliases, shell functions, NVM activation, or anything else defined in `.zshrc` / `.bashrc`. If you rely on a `gemini` alias that points at a wrapper script, or on NVM to select a Node version, run the script under your interactive shell instead:

```bash
zsh -i run-ai-describe.sh
# or, for bash users:
bash -i run-ai-describe.sh
```

`-i` makes the shell interactive, which sources your rc file before running the script. Aliases expand, functions are available, NVM `nvm use` lines apply.

For maximum fidelity (use the *exact* state of your current shell — same cwd, same env, same everything), `source` it:

```bash
source run-ai-describe.sh
```

Be aware that `source` runs the script in your current shell, so its `cd "$(dirname "$0")"` changes *your terminal's* working directory.

### Re-running and retries

`create-script` skips records that already have a successful `description` in `metadata.jsonl`. Each line in the emitted script is guarded by `[ -s proxies/<base>.json ]`, so re-running the script only processes images whose outputs are missing or empty. To redo one image: delete its `proxies/<base>.json`, rerun `create-script + bash + parse-ai-results`.

The script is sequential by default. For parallel runs, pipe it through GNU parallel:

```bash
grep -v '^[[:space:]]*#' run-ai-describe.sh | grep -v '^[[:space:]]*$' | parallel -j 4
```

## `parse-ai-results` semantics

For each record in `metadata.jsonl`:

- **Missing** `proxies/<base>.json` — record stays pending. Reported as `missing`.
- **Empty file** — record marked with `descriptionError = "empty output file"`. Reported as `failed`.
- **Unparseable JSON** — record marked with `descriptionError = "could not parse: …"`. Reported as `failed`.
- **Valid `ImageDescription`** — merged into `record.description`. Reported as `newly described`.

`parse-ai-results` is safe to rerun. Exit code is always 0; failures show up in the summary and in `preview.html`.

## Geocoding & landmarks (optional)

If you set `GOOGLE_MAPS_API_KEY`, each photo with GPS gets:

- **Geocode:** city, region, country, plus code, place id (no street address — addresses are never stored).
- **Landmark:** name of the nearest tourist attraction or POI within ~150 m, when one exists. Powered by Google Places.

Enable both APIs on the same key in your Google Cloud project:

- Geocoding API
- Places API (New)

```bash
cp .env.example .env
# edit .env and set GOOGLE_MAPS_API_KEY=your-key
```

Without a key, processing still works — geocoding and landmark lookup are skipped.

Coordinates are rounded before lookup so nearby photos share a cache entry. Lower `--geocode-precision` for venue shoots, raise it for road trips.
