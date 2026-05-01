import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { ProcessedImageRecord } from "../types.js";

export async function writeMetadataOutputs(outDir: string, records: ProcessedImageRecord[]): Promise<void> {
  await mkdir(outDir, { recursive: true });

  const jsonlPath = join(outDir, "metadata.jsonl");
  const jsonl = records.map((record) => JSON.stringify(record)).join("\n");

  await writeFile(jsonlPath, `${jsonl}\n`);
}
