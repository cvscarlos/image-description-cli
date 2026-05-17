import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";

import chalk from "chalk";
import pLimit from "p-limit";

import { writeMetadataOutputs } from "../services/exporters.js";
import { extractExif } from "../services/exif.js";
import { buildGeocodeCacheKey, GeocodingFatalError, reverseGeocodeWithGoogle } from "../services/geocode.js";
import { readGeocodeCache, writeGeocodeCache } from "../services/geocodeCache.js";
import { hashFile } from "../services/hash.js";
import { findNearestLandmark } from "../services/places.js";
import { createProgressReporter } from "../services/progress.js";
import { createProxyImage } from "../services/proxyImage.js";
import { scanImages } from "../services/scanner.js";
import type { GeocodeResult, ProcessedImageRecord, ProcessOptions, ToolAvailability } from "../types.js";
import { makeSafeRelativeName } from "../utils/paths.js";
import { detectTools } from "../utils/tools.js";

export async function runProcess(inputDir: string, options: ProcessOptions): Promise<void> {
  const tools = await detectTools();
  const outputBase = resolve(options.outDir ?? tmpdir());
  const outputDir = join(outputBase, "image-description-cli");

  if (!tools.imageTool) {
    throw new Error("No image proxy tool found. Install ImageMagick.");
  }

  if (!tools.exifTool) {
    throw new Error("No metadata tool found. Install ExifTool.");
  }

  const images = await scanImages(inputDir);
  const proxyDir = join(outputDir, "proxies");
  const geocodeCachePath = join(outputDir, "geocode-cache.json");
  const geocodeCache = await readGeocodeCache(geocodeCachePath);
  const geocodeRequests = new Map<string, Promise<GeocodeResult | null>>();
  const limit = pLimit(options.concurrency);
  const progress = createProgressReporter(images.length);
  const googleMapsApiKey = process.env.GOOGLE_MAPS_API_KEY;

  await mkdir(proxyDir, { recursive: true });

  let fatalError: GeocodingFatalError | undefined;

  let records: ProcessedImageRecord[];

  try {
    records = await Promise.all(
      images.map((imagePath) =>
        limit(async () => {
          if (fatalError) {
            throw fatalError;
          }

          try {
            const record = await processOneImage(
              inputDir,
              imagePath,
              proxyDir,
              options,
              tools,
              geocodeCache,
              geocodeRequests,
              googleMapsApiKey,
            );
            progress.tick(record);
            return record;
          } catch (error) {
            if (error instanceof GeocodingFatalError) {
              fatalError ??= error;
            }

            throw error;
          }
        }),
      ),
    );
  } catch (error) {
    progress.complete();

    if (error instanceof GeocodingFatalError) {
      await writeGeocodeCache(geocodeCachePath, geocodeCache);
      throw new Error(`${error.message}. Aborting: check that GOOGLE_MAPS_API_KEY is valid and Geocoding API is enabled.`);
    }

    throw error;
  }

  progress.complete();

  await writeGeocodeCache(geocodeCachePath, geocodeCache);
  await writeMetadataOutputs(outputDir, records);

  const failed = records.filter((record) => record.status === "failed").length;
  const processed = records.length - failed;

  console.log(`total: ${records.length}`);
  console.log(`processed: ${chalk.green(String(processed))}`);
  console.log(`failed: ${failed ? chalk.red(String(failed)) : chalk.green("0")}`);
  console.log(`proxy target size: ${options.targetSize}`);
  console.log(`geocode cache: ${geocodeCachePath}`);
  console.log(`geocoding: ${googleMapsApiKey ? "google maps" : chalk.yellow("skipped (missing GOOGLE_MAPS_API_KEY)")}`);
  console.log(`output: ${outputDir}`);

  if (!processed) {
    process.exitCode = 1;
  }
}

async function processOneImage(
  inputDir: string,
  imagePath: string,
  proxyDir: string,
  options: ProcessOptions,
  tools: ToolAvailability,
  geocodeCache: Map<string, GeocodeResult | null>,
  geocodeRequests: Map<string, Promise<GeocodeResult | null>>,
  googleMapsApiKey: string | undefined,
): Promise<ProcessedImageRecord> {
  const fileHash = await hashFile(imagePath);
  const base = makeSafeRelativeName(inputDir, imagePath);
  const proxyPath = join(proxyDir, `${base}.jpg`);

  try {
    await createProxyImage({
      longEdge: options.longEdge,
      quality: options.quality,
      sourcePath: imagePath,
      targetSize: options.targetSize,
      targetPath: proxyPath,
      tools,
    });

    const exif = await extractExif(imagePath);
    const geocodeCacheKey = getGeocodeCacheKey(exif.gpsLatitude, exif.gpsLongitude, options.geocodePrecision);
    const geocodeLookup = await lookupGeocode(
      geocodeCache,
      geocodeRequests,
      geocodeCacheKey,
      exif.gpsLatitude,
      exif.gpsLongitude,
      googleMapsApiKey,
    );

    return {
      base,
      exif,
      fileHash,
      geocode: geocodeLookup.geocode,
      geocodeCacheKey,
      geocodeError: geocodeLookup.error,
      proxyPath,
      sourcePath: imagePath,
      status: "processed",
    };
  } catch (error) {
    if (error instanceof GeocodingFatalError) {
      throw error;
    }

    return {
      base,
      error: error instanceof Error ? error.message : "Unknown processing error",
      fileHash,
      sourcePath: imagePath,
      status: "failed",
    };
  }
}

async function lookupGeocode(
  geocodeCache: Map<string, GeocodeResult | null>,
  geocodeRequests: Map<string, Promise<GeocodeResult | null>>,
  cacheKey: string | undefined,
  latitude: number | undefined,
  longitude: number | undefined,
  googleMapsApiKey: string | undefined,
): Promise<{ error?: string; geocode?: GeocodeResult }> {
  if (!cacheKey || !googleMapsApiKey) {
    return {};
  }

  try {
    return {
      geocode: (await getCachedGeocode(geocodeCache, geocodeRequests, cacheKey, latitude, longitude, googleMapsApiKey)) ?? undefined,
    };
  } catch (error) {
    if (error instanceof GeocodingFatalError) {
      throw error;
    }

    return {
      error: error instanceof Error ? error.message : "Unknown geocoding error",
    };
  }
}

async function getCachedGeocode(
  geocodeCache: Map<string, GeocodeResult | null>,
  geocodeRequests: Map<string, Promise<GeocodeResult | null>>,
  cacheKey: string,
  latitude: number | undefined,
  longitude: number | undefined,
  googleMapsApiKey: string,
): Promise<GeocodeResult | null> {
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey) ?? null;
  }

  const activeRequest = geocodeRequests.get(cacheKey);

  if (activeRequest) {
    return await activeRequest;
  }

  if (latitude == null || longitude == null) {
    return null;
  }

  const request = enrichLocation({
    apiKey: googleMapsApiKey,
    latitude,
    longitude,
  });

  geocodeRequests.set(cacheKey, request);

  try {
    const geocode = await request;
    geocodeCache.set(cacheKey, geocode);
    return geocode;
  } finally {
    geocodeRequests.delete(cacheKey);
  }
}

function getGeocodeCacheKey(latitude: number | undefined, longitude: number | undefined, precision: number): string | undefined {
  if (latitude == null || longitude == null) {
    return undefined;
  }

  return buildGeocodeCacheKey(latitude, longitude, precision);
}

async function enrichLocation(input: {
  apiKey: string;
  latitude: number;
  longitude: number;
}): Promise<GeocodeResult | null> {
  const geocode = await reverseGeocodeWithGoogle(input);

  if (!geocode) {
    return null;
  }

  const landmark = await findNearestLandmark(input).catch(() => undefined);

  return landmark ? { ...geocode, landmark } : geocode;
}
