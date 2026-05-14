# Image Description CLI

Local CLI for preparing image inputs before sending anything to an AI model.

It:

- scans an image folder recursively
- creates reduced JPG proxy images
- extracts EXIF/GPS metadata
- reverse geocodes GPS coordinates with Google Maps when configured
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

Create a local `.env` file when using Google Maps reverse geocoding:

```bash
cp .env.example .env
```

Then set:

```text
GOOGLE_MAPS_API_KEY=your-api-key
```

## Process Images

```bash
npm run dev -- process /path/to/images \
  --long-edge 1600 \
  --quality 70 \
  --target-size 100KB \
  --geocode-precision 4
```

Outputs:

- `<printed output path>/proxies/*.jpg`
- `<printed output path>/metadata.jsonl`
- `<printed output path>/geocode-cache.json`

If `--out-dir` is omitted, the CLI writes to the OS temp directory under `image-description-cli` and prints the full path at the end. Use `--out-dir <path>` to choose a specific destination.

The default proxy target is `100KB`, enforced by ImageMagick.

When `GOOGLE_MAPS_API_KEY` is present, GPS coordinates are reverse geocoded through Google Maps. Coordinates are rounded before lookup so nearby images reuse the same cache entry; the default precision is 4 decimal places, roughly street/block level. Increase it for road trips with many distinct stops, or lower it when many images were taken around the same venue.

## Inspect One Image

```bash
npm run dev -- inspect /path/to/image.heic
```

## Doctor

```bash
npm run doctor
```
