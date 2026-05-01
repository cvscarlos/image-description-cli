import { execa } from "execa";

import type { ToolAvailability } from "../types.js";

async function commandExists(command: string): Promise<boolean> {
  try {
    await execa("command", ["-v", command], { shell: true });
    return true;
  } catch {
    return false;
  }
}

export async function detectTools(): Promise<ToolAvailability> {
  const hasExiftool = await commandExists("exiftool");
  const hasMagick = await commandExists("magick");

  return {
    exifTool: hasExiftool ? "exiftool" : undefined,
    imageTool: hasMagick ? "magick" : undefined,
  };
}

export async function getCommandVersion(command: string): Promise<string | undefined> {
  try {
    const result = await execa(command, ["--version"]);
    return result.stdout.split("\n")[0];
  } catch {
    return undefined;
  }
}
