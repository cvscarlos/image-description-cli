import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

import { isSupportedImagePath } from "../utils/paths.js";

export async function scanImages(inputDir: string): Promise<string[]> {
  const entries = await readdir(inputDir, { withFileTypes: true });
  const imagePaths: string[] = [];

  for (const entry of entries) {
    const entryPath = join(inputDir, entry.name);

    if (entry.isDirectory()) {
      imagePaths.push(...(await scanImages(entryPath)));
      continue;
    }

    if (entry.isFile() && isSupportedImagePath(entryPath)) {
      imagePaths.push(entryPath);
      continue;
    }

    if (entry.isSymbolicLink() && isSupportedImagePath(entryPath) && (await pointsToFile(entryPath))) {
      imagePaths.push(entryPath);
    }
  }

  return imagePaths.sort();
}

async function pointsToFile(filePath: string): Promise<boolean> {
  try {
    const fileStat = await stat(filePath);
    return fileStat.isFile();
  } catch {
    return false;
  }
}
