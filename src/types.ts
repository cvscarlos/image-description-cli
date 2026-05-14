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
  geocode?: GeocodeResult;
  geocodeCacheKey?: string;
  geocodeError?: string;
  proxyPath?: string;
  sourcePath: string;
  status: "failed" | "processed";
}

export interface GeocodeResult {
  city?: string;
  country?: string;
  countryCode?: string;
  formattedAddress?: string;
  placeId?: string;
  plusCode?: string;
  region?: string;
  resultTypes: string[];
}

export interface ProcessOptions {
  concurrency: number;
  force: boolean;
  geocodePrecision: number;
  longEdge: number;
  outDir?: string;
  quality: number;
  targetSize: string;
}

export interface ToolAvailability {
  exifTool: "exiftool" | undefined;
  imageTool: "magick" | undefined;
}
