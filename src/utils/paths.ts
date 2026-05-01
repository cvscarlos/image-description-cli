import { extname, relative, sep } from "node:path";

import type { SupportedImageExtension } from "../types.js";

const supportedExtensions: readonly SupportedImageExtension[] = [
  ".avif",
  ".heic",
  ".heif",
  ".jpeg",
  ".jpg",
  ".png",
  ".tif",
  ".tiff",
  ".webp",
];

export function isSupportedImagePath(filePath: string): boolean {
  return supportedExtensions.includes(extname(filePath).toLowerCase() as SupportedImageExtension);
}

export function makeSafeRelativeName(rootDir: string, filePath: string): string {
  const relativePath = relative(rootDir, filePath);
  return relativePath.split(sep).join("__").replace(/\.[^.]+$/, "");
}
