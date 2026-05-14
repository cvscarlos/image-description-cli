import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import type { GeocodeResult } from "../types.js";

export type GeocodeCache = Map<string, GeocodeResult | null>;

export async function readGeocodeCache(filePath: string): Promise<GeocodeCache> {
  try {
    const content = await readFile(filePath, "utf8");
    const parsed = JSON.parse(content) as unknown;

    if (!isGeocodeCacheFile(parsed)) {
      return new Map();
    }

    return new Map(Object.entries(parsed));
  } catch (error) {
    if (isMissingFileError(error)) {
      return new Map();
    }

    throw error;
  }
}

export async function writeGeocodeCache(filePath: string, cache: GeocodeCache): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(Object.fromEntries(cache), null, 2)}\n`);
}

function isGeocodeCacheFile(value: unknown): value is Record<string, GeocodeResult | null> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
