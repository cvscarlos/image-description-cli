import { readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import chalk from "chalk";

import { parseJsonResponse } from "../services/aiCli.js";
import { writePreview } from "../services/preview.js";
import type { ImageDescription, ParseAiResultsOptions } from "../types.js";
import { parseRecordsJsonl } from "../utils/jsonl.js";

type OutputState =
  | { kind: "described"; description: ImageDescription }
  | { kind: "failed"; error: string }
  | { kind: "missing" };

export async function runParseAiResults(options: ParseAiResultsOptions): Promise<void> {
  const outputBase = resolve(options.outDir ?? tmpdir());
  const outputDir = join(outputBase, "image-description-cli");
  const metadataPath = join(outputDir, "metadata.jsonl");
  const previewPath = join(outputDir, "preview.html");
  const proxiesDir = join(outputDir, "proxies");

  const records = parseRecordsJsonl(await readFile(metadataPath, "utf8"));

  let described = 0;
  let failed = 0;
  let missing = 0;
  let alreadyDescribed = 0;

  const enriched = await Promise.all(records.map(async (record) => {
    if (record.description) {
      alreadyDescribed += 1;
      return record;
    }

    if (record.status === "failed" || !record.proxyPath) {
      return record;
    }

    const outputPath = join(proxiesDir, `${record.base}.json`);
    const state = await readOutput(outputPath);

    if (state.kind === "missing") {
      missing += 1;
      return record;
    }

    if (state.kind === "failed") {
      failed += 1;
      return { ...record, description: undefined, descriptionError: state.error };
    }

    described += 1;
    return { ...record, description: state.description, descriptionError: undefined };
  }));

  await writeFile(metadataPath, `${enriched.map((record) => JSON.stringify(record)).join("\n")}\n`);
  await writePreview(previewPath, enriched);

  console.log(chalk.bold("parse-ai-results"));
  console.log(`  ${chalk.dim("total:")}            ${records.length}`);
  console.log(`  ${chalk.dim("already described:")} ${alreadyDescribed}`);
  console.log(`  ${chalk.dim("newly described:")}   ${chalk.green(String(described))}`);
  console.log(`  ${chalk.dim("failed:")}            ${failed > 0 ? chalk.red(String(failed)) : "0"}`);
  console.log(`  ${chalk.dim("missing:")}           ${missing > 0 ? chalk.yellow(String(missing)) : "0"}`);
  console.log(`  ${chalk.dim("metadata:")}          ${metadataPath}`);
  console.log(`  ${chalk.dim("preview:")}           ${chalk.cyan(`file://${previewPath}`)}`);
}

async function readOutput(path: string): Promise<OutputState> {
  let size: number;

  try {
    const stats = await stat(path);

    size = stats.size;
  } catch (error) {
    if (isNotFound(error)) {
      return { kind: "missing" };
    }

    throw error;
  }

  if (size === 0) {
    return { kind: "failed", error: "empty output file" };
  }

  const content = await readFile(path, "utf8");

  try {
    const description = parseJsonResponse(content);

    return { kind: "described", description };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return { kind: "failed", error: message };
  }
}

function isNotFound(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === "ENOENT");
}

