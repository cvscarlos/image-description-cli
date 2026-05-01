import { execa } from "execa";

import type { ExifSubset } from "../types.js";

interface ExiftoolJson {
  Artist?: string;
  Copyright?: string;
  CreateDate?: string;
  DateTimeOriginal?: string;
  FileName?: string;
  GPSLatitude?: number;
  GPSLongitude?: number;
  GPSPosition?: string;
  ImageHeight?: number;
  ImageWidth?: number;
  LensModel?: string;
  MIMEType?: string;
  Make?: string;
  Model?: string;
  SourceFile?: string;
}

export async function extractExif(filePath: string): Promise<ExifSubset> {
  const result = await execa("exiftool", [
    "-json",
    "-n",
    "-SourceFile",
    "-FileName",
    "-MIMEType",
    "-ImageWidth",
    "-ImageHeight",
    "-DateTimeOriginal",
    "-CreateDate",
    "-GPSLatitude",
    "-GPSLongitude",
    "-GPSPosition",
    "-Make",
    "-Model",
    "-LensModel",
    "-Artist",
    "-Copyright",
    filePath,
  ]);
  const parsed = JSON.parse(result.stdout) as unknown;

  if (!Array.isArray(parsed) || !parsed.length) {
    throw new Error(`exiftool returned no metadata for ${filePath}`);
  }

  const item = parsed[0] as ExiftoolJson;

  return {
    artist: item.Artist,
    copyright: item.Copyright,
    createDate: item.CreateDate,
    dateTimeOriginal: item.DateTimeOriginal,
    fileName: item.FileName,
    gpsLatitude: item.GPSLatitude,
    gpsLongitude: item.GPSLongitude,
    gpsPosition: item.GPSPosition,
    imageHeight: item.ImageHeight,
    imageWidth: item.ImageWidth,
    lensModel: item.LensModel,
    make: item.Make,
    mimeType: item.MIMEType,
    model: item.Model,
    sourceFile: item.SourceFile ?? filePath,
    tool: "exiftool",
  };
}
