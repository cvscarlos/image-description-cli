import { access, constants } from "node:fs/promises";

import { execa } from "execa";

import type { ToolAvailability } from "../types.js";

const WHICH_COMMAND = process.platform === "win32" ? "where" : "which";

export async function commandExists(commandOrPath: string): Promise<boolean> {
  if (commandOrPath.includes("/") || commandOrPath.includes("\\")) {
    try {
      await access(commandOrPath, constants.X_OK);
      return true;
    } catch {
      return false;
    }
  }

  try {
    await execa(WHICH_COMMAND, [commandOrPath]);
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
