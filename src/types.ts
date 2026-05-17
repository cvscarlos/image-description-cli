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
  base: string;
  description?: ImageDescription;
  descriptionError?: string;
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

export interface ImageDescription {
  description: string;
  location?: string;
  tags: string[];
  technicalStyle: string[];
  title: string;
  utility: string[];
}

export interface CreateScriptOptions {
  ai: AiCliName;
  aiModel?: string;
  baseDescription?: string;
  baseDescriptionFile?: string;
  outDir?: string;
}

export interface ParseAiResultsOptions {
  outDir?: string;
}

export type AiCliName = "claude" | "codex" | "copilot" | "gemini";

export interface GeocodeResult {
  city?: string;
  country?: string;
  countryCode?: string;
  landmark?: Landmark;
  placeId?: string;
  plusCode?: string;
  region?: string;
  resultTypes: string[];
}

export interface Landmark {
  distanceMeters: number;
  name: string;
  placeId: string;
  types: string[];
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
