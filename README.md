# Image Description CLI

Local CLI for preparing image inputs before sending anything to an AI model.

It:

- scans an image folder recursively
- creates reduced JPG proxy images
- extracts EXIF/GPS metadata
- writes `metadata.jsonl`

## Requirements

- Node.js 24+
- ImageMagick `magick`: https://imagemagick.org/download/
- ExifTool `exiftool`: https://exiftool.org/

## Install

```bash
npm install
npm run build
```

## Process Images

```bash
npm run dev -- process /path/to/images \
  --long-edge 1600 \
  --quality 70 \
  --target-size 100KB
```

Outputs:

- `<printed output path>/proxies/*.jpg`
- `<printed output path>/metadata.jsonl`

If `--out-dir` is omitted, the CLI writes to the OS temp directory under `image-description-cli` and prints the full path at the end. Use `--out-dir <path>` to choose a specific destination.

The default proxy target is `100KB`, enforced by ImageMagick.

## Inspect One Image

```bash
npm run dev -- inspect /path/to/image.heic
```

## Doctor

```bash
npm run doctor
```
