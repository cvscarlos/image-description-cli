import { extractExif } from "../services/exif.js";
import { detectTools } from "../utils/tools.js";

export async function runInspect(imagePath: string): Promise<void> {
  const tools = await detectTools();

  if (!tools.exifTool) {
    throw new Error("No metadata tool found. Install ExifTool.");
  }

  const exif = await extractExif(imagePath);

  console.log(JSON.stringify(exif, null, 2));
}
