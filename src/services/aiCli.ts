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

export const AI_CLI_NAMES: readonly AiCliName[] = ["codex", "gemini", "claude", "copilot"];

const DEFAULT_MODELS: Partial<Record<AiCliName, string>> = {
  claude: "claude-haiku-4-5",
  codex: "gpt-5-mini",
  gemini: "gemini-flash-latest",
};

export function resolveModel(name: AiCliName, explicit?: string): string | undefined {
  return explicit ?? DEFAULT_MODELS[name];
}

export function composePromptFileContent(ai: AiCliName, basePrompt: string, proxyRelPath: string): string {
  switch (ai) {
    case "codex":
      return basePrompt;
    case "claude":
    case "gemini":
      return `${basePrompt}\n\nImage to analyze: @${proxyRelPath}`;
    case "copilot":
      return `${basePrompt}\n\nImage to analyze at path: ${proxyRelPath}`;
  }
}

export interface ScriptCommandInput {
  ai: AiCliName;
  base: string;
  modelEscaped?: string;
  schemaRelPath?: string;
}

export function composeShellInvocation(input: ScriptCommandInput): string {
  const promptPath = shellQuote(`prompts/${input.base}.txt`);
  const promptExpr = `"$(cat ${promptPath})"`;
  const proxyJpg = shellQuote(`proxies/${input.base}.jpg`);
  const modelTail = input.modelEscaped ? ` --model ${input.modelEscaped}` : "";

  switch (input.ai) {
    case "claude":
      return `claude -p ${promptExpr}${modelTail}`;
    case "codex":
      if (!input.schemaRelPath) {
        throw new Error("codex requires schemaRelPath");
      }

      return `codex exec --sandbox read-only --skip-git-repo-check --image ${proxyJpg} --output-schema ${shellQuote(input.schemaRelPath)}${modelTail} ${promptExpr}`;
    case "copilot":
      return `copilot -p ${promptExpr} --allow-all-tools --allow-all-paths -s --no-color --no-ask-user${modelTail}`;
    case "gemini":
      return `gemini -p ${promptExpr} -y${modelTail}`;
  }
}

const SAFE_SHELL_TOKEN = /^[A-Za-z0-9_./@:+,=-]+$/;

export function shellQuote(value: string): string {
  if (SAFE_SHELL_TOKEN.test(value)) {
    return value;
  }

  return `'${value.replace(/'/g, "'\\''")}'`;
}

export function parseJsonResponse(stdout: string): ImageDescription {
  const trimmed = stdout.trim();

  const raw = tryParseDescription(trimmed);

  if (raw) {
    return raw;
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);

  if (fenced?.[1]) {
    const fencedParsed = tryParseDescription(fenced[1]);

    if (fencedParsed) {
      return fencedParsed;
    }
  }

  let cursor = 0;

  while (cursor < trimmed.length) {
    const found = extractBalancedObject(trimmed, cursor);

    if (!found) {
      break;
    }

    const parsed = tryParseDescription(found.object);

    if (parsed) {
      return parsed;
    }

    cursor = found.endIndex;
  }

  throw new Error(`could not parse JSON. first 1500 chars: ${trimmed.slice(0, 1500)}`);
}

function tryParseDescription(text: string): ImageDescription | undefined {
  try {
    const parsed = JSON.parse(text) as Partial<ImageDescription>;

    if (parsed && typeof parsed.title === "string" && typeof parsed.description === "string") {
      return parsed as ImageDescription;
    }
  } catch {
    // fall through
  }

  return undefined;
}

function extractBalancedObject(text: string, fromIndex: number): { endIndex: number; object: string } | undefined {
  let depth = 0;
  let start = -1;

  for (let i = fromIndex; i < text.length; i += 1) {
    const char = text[i];

    if (char === "{") {
      if (depth === 0) {
        start = i;
      }

      depth += 1;
    } else if (char === "}") {
      depth -= 1;

      if (depth === 0 && start !== -1) {
        return { endIndex: i + 1, object: text.slice(start, i + 1) };
      }
    }
  }

  return undefined;
}
