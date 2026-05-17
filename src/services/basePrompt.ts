import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { IMAGE_DESCRIPTION_SCHEMA } from "./aiCli.js";

const BASE_INSTRUCTIONS =
  "You analyze a single photo and produce structured Unsplash-style metadata. Use the guide below to shape your output. Never invent locations or landmarks; rely on the confirmed facts in the request.";

const OUTPUT_INSTRUCTIONS = `## Output

Respond with a single JSON object matching this JSON Schema. Return only the JSON object — no prose, no markdown fences, no commentary.

\`\`\`json
${JSON.stringify(IMAGE_DESCRIPTION_SCHEMA, null, 2)}
\`\`\``;

export async function loadGuide(): Promise<string> {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const guidePath = resolve(moduleDir, "../../UNSPLASH_GUIDE.md");

  return await readFile(guidePath, "utf8");
}

export async function loadShootContext(options: {
  baseDescription?: string;
  baseDescriptionFile?: string;
}): Promise<string | undefined> {
  if (options.baseDescription && options.baseDescriptionFile) {
    throw new Error("--base-description and --base-description-file are mutually exclusive");
  }

  if (options.baseDescription) {
    return options.baseDescription.trim();
  }

  if (options.baseDescriptionFile) {
    const content = await readFile(options.baseDescriptionFile, "utf8");
    return content.trim();
  }

  return undefined;
}

export function buildPrompt(input: {
  guide: string;
  recordSummary: string;
  shootContext?: string;
}): string {
  const shoot = input.shootContext ? `## Shoot context\n\n${input.shootContext}\n` : "";
  const facts = `## Confirmed facts about this image\n\n${input.recordSummary}`;

  return [BASE_INSTRUCTIONS, input.guide, shoot, facts, OUTPUT_INSTRUCTIONS].filter((part) => part.length).join("\n\n");
}
