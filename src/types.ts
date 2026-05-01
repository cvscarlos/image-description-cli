export type SupportedImageExtension =
  | ".avif"
  | ".heic"
  | ".heif"
  | ".jpeg"
  | ".jpg"
  | ".png"
  | ".tif"
  | ".tiff"
  | ".webp";

export interface ExifSubset {
  artist?: string;
  copyright?: string;
  createDate?: string;
  dateTimeOriginal?: string;
  fileName?: string;
  gpsLatitude?: number;
  gpsLongitude?: number;
  gpsPosition?: string;
  imageHeight?: number;
  imageWidth?: number;
  lensModel?: string;
  make?: string;
  mimeType?: string;
  model?: string;
  sourceFile: string;
  tool: "exiftool";
}

export interface ProcessedImageRecord {
  error?: string;
  exif?: ExifSubset;
  fileHash: string;
  proxyPath?: string;
  sourcePath: string;
  status: "failed" | "processed";
}

export interface ProcessOptions {
  concurrency: number;
  force: boolean;
  longEdge: number;
  outDir?: string;
  quality: number;
  targetSize: string;
}

export interface ToolAvailability {
  exifTool: "exiftool" | undefined;
  imageTool: "magick" | undefined;
}
