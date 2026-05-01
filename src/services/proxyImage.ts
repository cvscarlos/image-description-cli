import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import { execa } from "execa";

import type { ToolAvailability } from "../types.js";

export interface ProxyImageOptions {
  longEdge: number;
  quality: number;
  sourcePath: string;
  targetSize: string;
  targetPath: string;
  tools: ToolAvailability;
}

export async function createProxyImage(options: ProxyImageOptions): Promise<void> {
  await mkdir(dirname(options.targetPath), { recursive: true });

  if (!options.tools.imageTool) {
    throw new Error("No image proxy tool found. Install ImageMagick.");
  }

  await execa("magick", [
    options.sourcePath,
    "-auto-orient",
    "-resize",
    `${options.longEdge}x${options.longEdge}>`,
    "-quality",
    String(options.quality),
    "-strip",
    "-interlace",
    "Plane",
    "-sampling-factor",
    "4:2:0",
    "-define",
    `jpeg:extent=${options.targetSize}`,
    options.targetPath,
  ]);
}
