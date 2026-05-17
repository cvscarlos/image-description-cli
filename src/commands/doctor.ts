import { execa } from "execa";
import chalk from "chalk";

import { AI_CLI_NAMES, resolveAiCommand } from "../services/aiCli.js";
import { commandExists, detectTools, getCommandVersion } from "../utils/tools.js";

export async function runDoctor(): Promise<void> {
  const tools = await detectTools();

  console.log(chalk.bold("image-description doctor"));
  console.log(`image proxy tool: ${formatTool(tools.imageTool)}`);
  console.log(`metadata tool: ${formatTool(tools.exifTool)}`);
  console.log(`google maps api key: ${formatBoolean(Boolean(process.env.GOOGLE_MAPS_API_KEY))}`);
  console.log(chalk.dim("  enable Geocoding API + Places API (New) for the same key"));

  for (const cli of AI_CLI_NAMES) {
    const command = resolveAiCommand(cli);
    const overridden = command.display !== cli;
    const label = overridden ? `${cli} cli (via ${command.display})` : `${cli} cli`;

    console.log(`${label}: ${formatBoolean(await commandExists(command.command))}`);
  }

  const magickVersion = await getCommandVersion("magick");
  const exiftoolVersion = await getExiftoolVersion();

  if (magickVersion) {
    console.log(`magick: ${magickVersion}`);
    console.log(`magick HEIC/HEIF support: ${formatBoolean(await hasImageMagickFormat("HEI[CF]"))}`);
    console.log(`magick JPEG support: ${formatBoolean(await hasImageMagickFormat("JPE?G"))}`);
  }

  if (exiftoolVersion) {
    console.log(`exiftool: ${exiftoolVersion}`);
  }

  if (!tools.imageTool || !tools.exifTool) {
    process.exitCode = 1;
  }
}

function formatBoolean(value: boolean): string {
  return value ? chalk.green("yes") : chalk.red("no");
}

function formatTool(tool: string | undefined): string {
  return tool ? chalk.green(tool) : chalk.red("missing");
}

async function hasImageMagickFormat(pattern: string): Promise<boolean> {
  try {
    const result = await execa("magick", ["-list", "format"]);
    return new RegExp(`^\\s+${pattern}\\*?\\s`, "im").test(result.stdout);
  } catch {
    return false;
  }
}

async function getExiftoolVersion(): Promise<string | undefined> {
  try {
    const result = await execa("exiftool", ["-ver"]);
    return result.stdout.trim();
  } catch {
    return undefined;
  }
}
