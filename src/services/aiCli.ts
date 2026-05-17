import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { execa } from "execa";

import type { AiCliName, ImageDescription } from "../types.js";

export const IMAGE_DESCRIPTION_SCHEMA = {
  additionalProperties: false,
  properties: {
    description: { type: "string" },
    location: { type: "string" },
    tags: { items: { type: "string" }, type: "array" },
    technicalStyle: { items: { type: "string" }, type: "array" },
    title: { type: "string" },
    utility: { items: { type: "string" }, type: "array" },
  },
  required: ["title", "description", "technicalStyle", "tags", "utility"],
  type: "object",
} as const;

export interface AiCliInput {
  command: ResolvedAiCommand;
  imagePath: string;
  model?: string;
  prompt: string;
}

export interface ResolvedAiCommand {
  args: string[];
  command: string;
  display: string;
}

export interface AiCli {
  describe(input: AiCliInput): Promise<ImageDescription>;
  name: AiCliName;
}

let schemaPath: string | undefined;

// Strip `npm_*` env vars injected by our own `npm run`. They leak the
// project's npm config (prefix, cache, etc.) into child processes,
// which breaks wrapper scripts that run `npm exec` / `npx` internally.
function spawnEnv(): NodeJS.ProcessEnv {
  const cleaned: NodeJS.ProcessEnv = {};

  for (const [key, value] of Object.entries(process.env)) {
    if (!key.startsWith("npm_") && key !== "INIT_CWD") {
      cleaned[key] = value;
    }
  }

  return cleaned;
}

const ADAPTERS: Record<AiCliName, AiCli> = {
  claude: {
    name: "claude",
    async describe(input) {
      const promptWithImage = `${input.prompt}\n\nImage to analyze: @${input.imagePath}`;
      const args = ["-p", promptWithImage];

      if (input.model) {
        args.push("--model", input.model);
      }

      const result = await runAiCommand(input.command, args);

      return parseJsonResponse(result.stdout);
    },
  },
  codex: {
    name: "codex",
    async describe(input) {
      const schemaFile = await ensureSchemaFile();
      const args = [
        "exec",
        "--sandbox",
        "read-only",
        "--skip-git-repo-check",
        "--image",
        input.imagePath,
        "--output-schema",
        schemaFile,
      ];

      if (input.model) {
        args.push("--model", input.model);
      }

      args.push(input.prompt);

      const result = await runAiCommand(input.command, args);

      return parseJsonResponse(result.stdout);
    },
  },
  copilot: {
    name: "copilot",
    async describe(input) {
      const promptWithImage = `${input.prompt}\n\nImage to analyze at path: ${input.imagePath}`;
      const args = [
        "-p",
        promptWithImage,
        "--allow-all-tools",
        "--allow-all-paths",
        "-s",
        "--no-color",
        "--no-ask-user",
      ];

      if (input.model) {
        args.push("--model", input.model);
      }

      const result = await runAiCommand(input.command, args);

      return parseJsonResponse(result.stdout);
    },
  },
  gemini: {
    name: "gemini",
    async describe(input) {
      const promptWithImage = `${input.prompt}\n\nImage to analyze: @${input.imagePath}`;
      const args = ["-p", promptWithImage, "-y"];

      if (input.model) {
        args.push("--model", input.model);
      }

      const result = await runAiCommand(input.command, args);

      return parseJsonResponse(result.stdout);
    },
  },
};

export const AI_CLI_NAMES: readonly AiCliName[] = ["codex", "gemini", "claude", "copilot"];

export const DEFAULT_MODELS: Partial<Record<AiCliName, string>> = {
  claude: "claude-haiku-4-5",
  codex: "gpt-5-mini",
  gemini: "gemini-flash-latest",
};

export function selectAiCli(name: AiCliName): AiCli {
  const adapter = ADAPTERS[name];

  if (!adapter) {
    throw new Error(`Unknown AI CLI: ${String(name)}`);
  }

  return adapter;
}

export function resolveModel(name: AiCliName, explicit?: string): string | undefined {
  return explicit ?? DEFAULT_MODELS[name];
}

export function resolveAiCommand(name: AiCliName, explicitCommand?: string, explicitArgs?: string[]): ResolvedAiCommand {
  const envPrefix = name.toUpperCase();
  const command = explicitCommand ?? process.env[`${envPrefix}_COMMAND`] ?? name;
  const args = explicitArgs?.length ? explicitArgs : parseCommandArgs(process.env[`${envPrefix}_ARGS`]);

  return {
    args,
    command,
    display: [command, ...args].join(" "),
  };
}

const NOISY_LINE_PATTERNS = [
  /^YOLO mode/i,
  /^Loaded cached credentials/i,
  /^Using config file/i,
];

export function extractAiCliError(error: unknown): string {
  if (error && typeof error === "object") {
    const stderr = "stderr" in error ? String((error as { stderr?: unknown }).stderr ?? "").trim() : "";
    const stdout = "stdout" in error ? String((error as { stdout?: unknown }).stdout ?? "").trim() : "";
    const combined = [stderr, stdout].filter((value) => value.length > 0).join("\n").trim();

    if (combined) {
      const cleaned = combined
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .filter((line) => !NOISY_LINE_PATTERNS.some((pattern) => pattern.test(line)))
        .join("\n");

      if (cleaned) {
        return cleaned;
      }
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

async function ensureSchemaFile(): Promise<string> {
  if (schemaPath) {
    return schemaPath;
  }

  const directory = await mkdtemp(join(tmpdir(), "image-description-cli-"));
  const filePath = join(directory, "schema.json");

  await writeFile(filePath, JSON.stringify(IMAGE_DESCRIPTION_SCHEMA));
  schemaPath = filePath;

  return filePath;
}

async function runAiCommand(command: ResolvedAiCommand, generatedArgs: string[]) {
  return await execa(command.command, [...command.args, ...generatedArgs], { env: spawnEnv() });
}

function parseCommandArgs(value: string | undefined): string[] {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;

    if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) {
      return parsed;
    }
  } catch {
    return [value];
  }

  return [value];
}

function parseJsonResponse(stdout: string): ImageDescription {
  const trimmed = stdout.trim();

  try {
    return JSON.parse(trimmed) as ImageDescription;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);

    if (fenced?.[1]) {
      return JSON.parse(fenced[1]) as ImageDescription;
    }

    const objectMatch = trimmed.match(/\{[\s\S]*\}/);

    if (objectMatch) {
      return JSON.parse(objectMatch[0]) as ImageDescription;
    }

    throw new Error(`AI CLI did not return JSON. First 200 chars: ${trimmed.slice(0, 200)}`);
  }
}
