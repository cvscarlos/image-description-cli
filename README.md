# Image Description CLI

Prepare a folder of photos for AI captioning. The CLI:

1. Builds small JPG proxies.
2. Extracts EXIF/GPS.
3. Reverse‑geocodes and finds nearby landmarks (optional).
4. Generates Unsplash‑style titles, descriptions, and tags using a local AI CLI you already have (`codex`, `gemini`, …) — no API keys required.

Everything lands in a single `metadata.jsonl` you can hand to any downstream tool.

## Quick start

```bash
npm install

# 1. Build proxies, extract EXIF, geocode, find landmarks.
npm run dev -- process /path/to/images

# 2. Add AI titles, descriptions, and tags. Uses `codex` by default.
npm run dev -- describe \
  --base-description "a sunny day at the zoo taking pictures of animals"
```

Both commands share the same `--out-dir` convention (defaults to OS temp). If you ran `process` with `--out-dir ~/Desktop`, pass the same flag to `describe`. Step 2 is optional; skip it if you only need EXIF + geocode.

## Requirements

- Node.js 24+
- [ImageMagick](https://imagemagick.org/download/) (`magick`)
- [ExifTool](https://exiftool.org/) (`exiftool`)
- Optional: a local AI CLI for the `describe` step. Supported: `codex` (default), `gemini`, `claude`, `copilot`.

Run `npm run doctor` to verify what you have.

## Output

Everything is written to `<out-dir>/image-description-cli/`:

```
image-description-cli/
├── proxies/           # small JPGs, one per source image
├── metadata.jsonl     # one line per image (EXIF + geocode + landmark + AI description)
└── geocode-cache.json # rounded‑coordinate cache (geocode + landmark, reused across runs)
```

If `--out-dir` is omitted, the parent is the OS temp directory.

## Commands

| Command                   | What it does                                                |
| ------------------------- | ----------------------------------------------------------- |
| `process <inputDir>`      | Scan a folder and produce proxies + metadata                |
| `describe <metadataPath>` | Add AI titles, descriptions, and tags to a `metadata.jsonl` |
| `inspect <imagePath>`     | Print EXIF for a single image                               |
| `doctor`                  | Check tools and API keys                                    |

## `process` options

| Option                 | Default | Description                                                       |
| ---------------------- | ------- | ----------------------------------------------------------------- |
| `--out-dir <path>`     | OS temp | Parent folder. Output goes into `<path>/image-description-cli/`.  |
| `--long-edge <px>`     | `1600`  | Longest edge of the proxy JPG in pixels.                          |
| `--quality <1–100>`    | `70`    | JPG quality.                                                      |
| `--target-size <size>` | `100KB` | Target proxy size (e.g. `100KB`, `1MB`). Enforced by ImageMagick. |
| `--geocode-precision`  | `4`     | Decimal places used to round GPS before geocoding (cache key).    |
| `--concurrency <n>`    | `2`     | Number of images processed in parallel.                           |

## `describe` options

Takes the `metadata.jsonl` written by `process` and rewrites it in place, adding a `description` field per image (title, description, technical style, tags, optional location, utility). Calls a local AI CLI under the hood — pick the one you already use.

| Option                           | Default   | Description                                                                                       |
| -------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `[outDir]` (positional)          | OS temp   | Parent of `image-description-cli/` from a previous `process` run. Same default as `process`.      |
| `--ai <cli>`                     | `codex`   | Which CLI to call: `codex`, `gemini`, `claude`, `copilot`.                                        |
| `--ai-command <command>`         | —         | Command used to launch the AI CLI. Overrides PATH and `*_COMMAND` env vars.                       |
| `--ai-command-arg <arg>`         | —         | Argument passed before generated AI CLI args. Repeat for multiple args.                           |
| `--ai-model <id>`                | see below | Override the model. Pass `gpt-5`, `gemini-2.5-pro`, `claude-sonnet-4-6`, etc. for higher quality. |
| `--base-description <text>`      | —         | Shoot context appended to the prompt.                                                             |
| `--base-description-file <path>` | —         | Markdown file with shoot context. Mutually exclusive with `--base-description`.                   |
| `--concurrency <n>`              | `2`       | Images described in parallel.                                                                     |

How each adapter sends the image, and the cheap/fast model picked by default (override with `--ai-model`):

| CLI       | Default model         | Image flag                    | Schema enforcement       | Notes                                                                                                        |
| --------- | --------------------- | ----------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `codex`   | `gpt-5-mini`          | native `--image`              | native `--output-schema` | Strongest fit. Runs `codex exec --sandbox read-only`.                                                        |
| `gemini`  | `gemini-flash-latest` | `@<path>` reference in prompt | via prompt + parser      | Adds `-y` for non-interactive. Auto-tracks the newest Flash release.                                         |
| `claude`  | `claude-haiku-4-5`    | `@<path>` reference in prompt | via prompt + parser      | Uses `claude -p`.                                                                                            |
| `copilot` | CLI default           | file path mentioned in prompt | via prompt + parser      | Adds `--allow-all-tools --allow-all-paths -s --no-color --no-ask-user`. Vision quality depends on the model. |

Defaults are picked for short tags + one-sentence descriptions on stock-photo workflows — fast and cheap. Override with `--ai-model gpt-5` (or `gemini-2.5-pro`, `claude-sonnet-4-6`, etc.) when you want stronger output.

Each call sends the proxy JPG, the EXIF/geocode/landmark facts, [`UNSPLASH_GUIDE.md`](./UNSPLASH_GUIDE.md), and your shoot context. No API keys are required — the adapter uses whatever auth you already have configured for the chosen CLI.

### Commands, wrappers, and shell aliases

If your shell aliases the CLI to a wrapper script (e.g. `gemini` → `~/my-executables/gemini-run.sh`), the alias **won't** be visible to the subprocess this tool spawns. Configure a command instead, similar to Docker or MCP `command`/`args` entries.

**Per-run flag:**

```bash
npm run dev -- describe \
  --ai gemini \
  --ai-command zsh \
  --ai-command-arg -c \
  --ai-command-arg '$(brew --prefix node)/bin/npm exec --no -- gemini "$@"' \
  --ai-command-arg gemini
```

The `"$@"` is important for shell commands: this CLI appends the generated prompt/image/model args after your configured args.

**Env vars (sticky across runs):**

```bash
# in your shell rc or local .env; *_ARGS is a JSON string array
GEMINI_COMMAND=zsh
GEMINI_ARGS=["-c","$(brew --prefix node)/bin/npm exec --no -- gemini \"$@\"","gemini"]
CODEX_COMMAND=zsh
CODEX_ARGS=["-c","$(brew --prefix node)/bin/npm exec --no -- codex \"$@\"","codex"]
```

Precedence: `--ai-command` / `--ai-command-arg` > `*_COMMAND` / `*_ARGS` env vars > bare command on PATH. Run `npm run doctor` to confirm — when an override is active, the line will look like `gemini cli (via zsh -c ...): yes`. The `describe` summary also prints the resolved command in dim text after the model.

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
