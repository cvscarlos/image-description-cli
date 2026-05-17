import type { GeocodeResult } from "../types.js";

interface GoogleGeocodeAddressComponent {
  long_name?: string;
  short_name?: string;
  types?: string[];
}

interface GoogleGeocodeResult {
  address_components?: GoogleGeocodeAddressComponent[];
  place_id?: string;
  types?: string[];
}

interface GoogleGeocodeResponse {
  plus_code?: {
    compound_code?: string;
    global_code?: string;
  };
  results?: GoogleGeocodeResult[];
  status?: string;
}

const FATAL_GEOCODING_STATUSES = new Set([
  "INVALID_REQUEST",
  "OVER_DAILY_LIMIT",
  "OVER_QUERY_LIMIT",
  "REQUEST_DENIED",
]);

export class GeocodingFatalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeocodingFatalError";
  }
}

export function buildGeocodeCacheKey(latitude: number, longitude: number, precision: number): string {
  return `${roundCoordinate(latitude, precision)},${roundCoordinate(longitude, precision)}`;
}

export async function reverseGeocodeWithGoogle(input: {
  apiKey: string;
  latitude: number;
  longitude: number;
}): Promise<GeocodeResult | undefined> {
  const params = new URLSearchParams({
    key: input.apiKey,
    latlng: `${input.latitude},${input.longitude}`,
  });
  const response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`);

  if (!response.ok) {
    throw new Error(`Google Maps Geocoding request failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as GoogleGeocodeResponse;

  if (data.status && data.status !== "OK" && data.status !== "ZERO_RESULTS") {
    const message = `Google Maps Geocoding request failed with status ${data.status}`;

    if (FATAL_GEOCODING_STATUSES.has(data.status)) {
      throw new GeocodingFatalError(message);
    }

    throw new Error(message);
  }

  const result = data.results?.[0];

  if (!result) {
    return undefined;
  }

  return {
    city: findAddressComponent(result, ["locality", "postal_town"]),
    country: findAddressComponent(result, ["country"]),
    countryCode: findAddressComponent(result, ["country"], "short_name"),
    placeId: result.place_id,
    plusCode: data.plus_code?.compound_code ?? data.plus_code?.global_code,
    region: findAddressComponent(result, ["administrative_area_level_1"]),
    resultTypes: result.types ?? [],
  };
}

function findAddressComponent(
  result: GoogleGeocodeResult,
  targetTypes: string[],
  field: "long_name" | "short_name" = "long_name",
): string | undefined {
  const component = result.address_components?.find((candidate) => {
    return targetTypes.some((targetType) => candidate.types?.includes(targetType));
  });

  return component?.[field];
}

function roundCoordinate(value: number, precision: number): string {
  return value.toFixed(precision);
}
