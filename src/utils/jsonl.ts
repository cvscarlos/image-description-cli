import type { ProcessedImageRecord } from "../types.js";

export function parseRecordsJsonl(content: string): ProcessedImageRecord[] {
  return content
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as ProcessedImageRecord);
}
