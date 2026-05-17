#!/usr/bin/env node
import { Command, InvalidArgumentError } from "commander";

import { runCreateScript } from "./commands/createScript.js";
import { runDoctor } from "./commands/doctor.js";
import { runParseAiResults } from "./commands/parseAiResults.js";
import { runProcess } from "./commands/process.js";
import { AI_CLI_NAMES } from "./services/aiCli.js";
import { loadLocalEnv } from "./services/env.js";
import type { AiCliName, CreateScriptOptions, ParseAiResultsOptions, ProcessOptions } from "./types.js";

loadLocalEnv();

const program = new Command();

program.name("image-description").description("Prepare local image metadata inputs").version("0.1.0");

program
  .command("process")
  .argument("<inputDir>", "directory of source images")
  .option("--out-dir <path>", "output directory. Defaults to an OS temp directory.")
  .option("--long-edge <n>", "proxy image longest edge in pixels", parsePositiveInteger, 1600)
  .option("--quality <n>", "JPG quality from 1 to 100", parseQuality, 70)
  .option("--target-size <size>", "target proxy JPG size for ImageMagick, for example 100KB", parseTargetSize, "100KB")
  .option("--geocode-precision <n>", "decimal places for rounded GPS geocode cache keys", parseGeocodePrecision, 4)
  .option("--concurrency <n>", "number of images to process at once", parsePositiveInteger, 2)
  .option("--force", "reserved for future cache reprocessing", false)
  .action(async (inputDir: string, commandOptions: ProcessOptions) => {
    await runProcess(inputDir, commandOptions);
  });

program
  .command("create-script")
  .description("emit run-ai-describe.sh + per-image prompts. Does not call the AI.")
  .argument("[outDir]", "parent of image-description-cli/ from a previous process run. Defaults to OS temp.")
  .option("--ai <cli>", `AI CLI the script will call (${AI_CLI_NAMES.join("|")})`, parseAiCli, "codex")
  .option("--ai-model <id>", "model id appended to each AI invocation")
  .option("--base-description <text>", "shoot context appended to every prompt")
  .option("--base-description-file <path>", "markdown file with shoot context (mutually exclusive with --base-description)")
  .action(async (outDir: string | undefined, commandOptions: CreateScriptOptions) => {
    await runCreateScript({ ...commandOptions, outDir });
  });

program
  .command("parse-ai-results")
  .description("parse AI outputs from proxies/, merge into metadata.jsonl, write preview.html.")
  .argument("[outDir]", "parent of image-description-cli/ from a previous process run. Defaults to OS temp.")
  .action(async (outDir: string | undefined, commandOptions: ParseAiResultsOptions) => {
    await runParseAiResults({ ...commandOptions, outDir });
  });

program.command("doctor").description("check local tool availability").action(runDoctor);

program.parseAsync().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(message);
  process.exitCode = 1;
});

function parsePositiveInteger(value: string): number {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new InvalidArgumentError("value must be a positive integer");
  }

  return parsed;
}

function parseQuality(value: string): number {
  const parsed = parsePositiveInteger(value);

  if (parsed > 100) {
    throw new InvalidArgumentError("quality must be between 1 and 100");
  }

  return parsed;
}

function parseTargetSize(value: string): string {
  if (!/^\d+(?:KB|MB)$/i.test(value)) {
    throw new InvalidArgumentError("target size must look like 100KB or 1MB");
  }

  return value.toUpperCase();
}

function parseGeocodePrecision(value: string): number {
  const parsed = parsePositiveInteger(value);

  if (parsed > 7) {
    throw new InvalidArgumentError("geocode precision must be between 1 and 7");
  }

  return parsed;
}

function parseAiCli(value: string): AiCliName {
  if ((AI_CLI_NAMES as readonly string[]).includes(value)) {
    return value as AiCliName;
  }

  throw new InvalidArgumentError(`--ai must be one of: ${AI_CLI_NAMES.join(", ")}`);
}
