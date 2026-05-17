import type { Landmark } from "../types.js";

const LANDMARK_RADIUS_METERS = 150;
const PREFERRED_TYPES = ["tourist_attraction", "point_of_interest"];

interface PlacesNearbyResponse {
  places?: PlacesPlace[];
}

interface PlacesPlace {
  displayName?: { text?: string };
  id?: string;
  location?: { latitude?: number; longitude?: number };
  types?: string[];
}

export async function findNearestLandmark(input: {
  apiKey: string;
  latitude: number;
  longitude: number;
}): Promise<Landmark | undefined> {
  for (const type of PREFERRED_TYPES) {
    const place = await searchNearby(input, type);

    if (place) {
      return place;
    }
  }

  return undefined;
}

async function searchNearby(
  input: { apiKey: string; latitude: number; longitude: number },
  includedType: string,
): Promise<Landmark | undefined> {
  const response = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
    body: JSON.stringify({
      includedTypes: [includedType],
      locationRestriction: {
        circle: {
          center: { latitude: input.latitude, longitude: input.longitude },
          radius: LANDMARK_RADIUS_METERS,
        },
      },
      maxResultCount: 1,
      rankPreference: "DISTANCE",
    }),
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": input.apiKey,
      "X-Goog-FieldMask": "places.id,places.displayName,places.types,places.location",
    },
    method: "POST",
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Google Places Nearby Search failed with HTTP ${response.status}: ${body}`);
  }

  const data = (await response.json()) as PlacesNearbyResponse;
  const place = data.places?.[0];

  if (!place?.id || !place.displayName?.text || !place.location) {
    return undefined;
  }

  return {
    distanceMeters: haversineMeters(
      input.latitude,
      input.longitude,
      place.location.latitude ?? input.latitude,
      place.location.longitude ?? input.longitude,
    ),
    name: place.displayName.text,
    placeId: place.id,
    types: place.types ?? [],
  };
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const earthRadiusMeters = 6_371_000;
  const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(lat2 - lat1);
  const deltaLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(deltaLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(earthRadiusMeters * c);
}
