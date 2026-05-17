import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import chalk from "chalk";
import pLimit from "p-limit";

import { extractAiCliError, resolveAiCommand, resolveModel, selectAiCli, type AiCli, type ResolvedAiCommand } from "../services/aiCli.js";
import { buildPrompt, loadGuide, loadShootContext } from "../services/basePrompt.js";
import { createProgressReporter } from "../services/progress.js";
import type { DescribeOptions, ProcessedImageRecord } from "../types.js";

export async function runDescribe(options: DescribeOptions): Promise<void> {
  const outputBase = resolve(options.outDir ?? tmpdir());
  const metadataPath = join(outputBase, "image-description-cli", "metadata.jsonl");
  const shootContext = await loadShootContext(options);
  const content = await readFile(metadataPath, "utf8");
  const records = parseJsonl(content);
  const guide = await loadGuide();
  const aiCli = selectAiCli(options.ai);
  const command = resolveAiCommand(options.ai, options.aiCommand, options.aiCommandArg);
  const model = resolveModel(options.ai, options.aiModel);
  const limit = pLimit(options.concurrency);
  const progress = createProgressReporter(records.length);

  let described = 0;
  let skipped = 0;
  let firstError: Error | undefined;
  let enriched: ProcessedImageRecord[];

  try {
    enriched = await Promise.all(
      records.map((record) =>
        limit(async () => {
          if (firstError) {
            throw firstError;
          }

          const result = await describeRecord(record, { aiCli, command, guide, model, shootContext });

          progress.tick(result.record);

          if (result.outcome === "failed") {
            firstError ??= buildDescribeFailedError({
              aiName: aiCli.name,
              imagePath: record.sourcePath,
              model,
              reason: result.record.descriptionError ?? "unknown error",
            });
            throw firstError;
          }

          if (result.outcome === "described") {
            described += 1;
          } else {
            skipped += 1;
          }

          return result.record;
        }),
      ),
    );
  } catch (error) {
    progress.complete();
    throw error instanceof Error ? error : new Error(String(error));
  }

  progress.complete();

  await writeFile(metadataPath, `${enriched.map((record) => JSON.stringify(record)).join("\n")}\n`);

  console.log(`total: ${records.length}`);
  console.log(`described: ${chalk.green(String(described))}`);
  console.log(`skipped: ${skipped}`);
  console.log(`ai cli: ${aiCli.name}${model ? ` (${model})` : ""}${command.display !== aiCli.name ? chalk.dim(` [${command.display}]`) : ""}`);
  console.log(`shoot context: ${shootContext ? chalk.green("yes") : "none"}`);
  console.log(`output: ${metadataPath}`);
}

async function describeRecord(
  record: ProcessedImageRecord,
  context: { aiCli: AiCli; command: ResolvedAiCommand; guide: string; model?: string; shootContext?: string },
): Promise<{ outcome: "described" | "failed" | "skipped"; record: ProcessedImageRecord }> {
  if (record.status === "failed" || !record.proxyPath) {
    return { outcome: "skipped", record };
  }

  try {
    const prompt = buildPrompt({
      guide: context.guide,
      recordSummary: buildRecordSummary(record),
      shootContext: context.shootContext,
    });
    const description = await context.aiCli.describe({
      command: context.command,
      imagePath: record.proxyPath,
      model: context.model,
      prompt,
    });

    return {
      outcome: "described",
      record: { ...record, description, descriptionError: undefined },
    };
  } catch (error) {
    return {
      outcome: "failed",
      record: {
        ...record,
        description: undefined,
        descriptionError: extractAiCliError(error),
      },
    };
  }
}

function buildDescribeFailedError(input: {
  aiName: string;
  imagePath: string;
  model?: string;
  reason: string;
}): Error {
  const indentedReason = input.reason
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
  const message = [
    chalk.red.bold("✗ describe failed"),
    `  ${chalk.dim("image:")} ${input.imagePath}`,
    `  ${chalk.dim("ai:   ")} ${input.aiName}${input.model ? ` (${input.model})` : ""}`,
    "",
    indentedReason,
  ].join("\n");

  return new Error(message);
}

function parseJsonl(content: string): ProcessedImageRecord[] {
  return content
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as ProcessedImageRecord);
}

function buildRecordSummary(record: ProcessedImageRecord): string {
  const facts: string[] = [];

  if (record.exif?.dateTimeOriginal) {
    facts.push(`Captured: ${record.exif.dateTimeOriginal}`);
  }

  const camera = [record.exif?.make, record.exif?.model].filter(Boolean).join(" ");

  if (camera) {
    facts.push(`Camera: ${camera}`);
  }

  if (record.exif?.lensModel) {
    facts.push(`Lens: ${record.exif.lensModel}`);
  }

  if (record.geocode?.city) {
    facts.push(`City: ${record.geocode.city}`);
  }

  if (record.geocode?.region) {
    facts.push(`Region: ${record.geocode.region}`);
  }

  if (record.geocode?.country) {
    facts.push(`Country: ${record.geocode.country}`);
  }

  if (record.geocode?.landmark) {
    facts.push(`Nearby landmark: ${record.geocode.landmark.name} (~${record.geocode.landmark.distanceMeters}m away)`);
  }

  if (!facts.length) {
    return "No EXIF or location facts are available. Use only what is visible in the image.";
  }

  return `Use these confirmed facts only — do not invent location or landmark details:\n${facts.map((fact) => `- ${fact}`).join("\n")}`;
}
