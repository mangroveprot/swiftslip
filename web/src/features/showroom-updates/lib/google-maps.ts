/**
 * Google Maps links and the small preview embedded in the Edit showroom form.
 *
 * The saved map link can be any web link (the owner may paste a different map
 * service), so only Google Maps links get a preview. A Google Maps link usually
 * carries the exact pin in its URL (`@lat,lng`, `!3d…!4d…`, or a `q`/`query`
 * parameter). A short share link has none of those, so the drawer expands it
 * through the API first; the typed Location is only a fallback if that fails.
 */
import { isHttpUrl } from "@swiftslip/shared/showroom-updates";

export const DEFAULT_GOOGLE_MAPS_ZOOM = 15;
export const MIN_GOOGLE_MAPS_ZOOM = 3;
export const MAX_GOOGLE_MAPS_ZOOM = 20;

export type GoogleMapsPreview = {
  /** What the embed searches for: coordinates when known, else the place text. */
  query: string;
  /** True when Google itself will draw the pin for the coordinates. */
  hasNativeMarker: boolean;
  defaultZoom: number;
};

type ParsedGoogleMapsLink = {
  coords: string | null;
  place: string | null;
  zoom: number | null;
};

function isGoogleMapsHost(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (host === "maps.app.goo.gl") return true;
  if (host === "goo.gl") return url.pathname.startsWith("/maps");
  if (host === "maps.google.com" || host.startsWith("maps.google.")) return true;
  if (host === "google.com" || host.endsWith(".google.com")) {
    return url.pathname === "/maps" || url.pathname.startsWith("/maps/");
  }
  // Regional Google domains such as google.com.ph or google.co.uk.
  return (
    /^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) &&
    (url.pathname === "/maps" || url.pathname.startsWith("/maps/"))
  );
}

export function isGoogleMapsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!isHttpUrl(trimmed)) return false;
  try {
    return isGoogleMapsHost(new URL(trimmed));
  } catch {
    return false;
  }
}

function safeDecode(text: string): string {
  const spaced = text.replace(/\+/g, " ");
  try {
    return decodeURIComponent(spaced);
  } catch {
    return spaced;
  }
}

function coordsOf(latText: string, lngText: string): string | null {
  const lat = Number(latText);
  const lng = Number(lngText);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return `${lat},${lng}`;
}

function coordsFromParam(value: string): string | null {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)(?:\s*\([^)]*\))?\s*$/.exec(value);
  if (!match) return null;
  return coordsOf(match[1]!, match[2]!);
}

function zoomOf(value: string | null | undefined): number | null {
  if (value == null || value.trim() === "") return null;
  const zoom = Number(value);
  if (!Number.isFinite(zoom)) return null;
  return Math.min(MAX_GOOGLE_MAPS_ZOOM, Math.max(MIN_GOOGLE_MAPS_ZOOM, Math.round(zoom)));
}

function parseGoogleMapsLink(value: string): ParsedGoogleMapsLink | null {
  const trimmed = value.trim();
  if (!isGoogleMapsUrl(trimmed)) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  let coords: string | null = null;
  let place: string | null = null;
  let zoom = zoomOf(url.searchParams.get("z"));

  const atMatch = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,([0-9.]+)z)?/i.exec(url.pathname);
  if (atMatch) {
    coords = coordsOf(atMatch[1]!, atMatch[2]!);
    if (zoom == null && atMatch[3]) zoom = zoomOf(atMatch[3]);
  }

  if (coords == null) {
    const dataMatch = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(trimmed);
    if (dataMatch) coords = coordsOf(dataMatch[1]!, dataMatch[2]!);
  }

  for (const name of ["q", "query", "ll", "center", "destination", "daddr"]) {
    const raw = url.searchParams.get(name)?.trim();
    if (!raw) continue;
    const fromParam = coordsFromParam(raw);
    if (fromParam) {
      coords ??= fromParam;
      continue;
    }
    if (
      place == null &&
      (name === "q" || name === "query" || name === "destination" || name === "daddr")
    ) {
      place = raw;
    }
  }

  const pathMatch = /^\/maps\/(?:place|search)\/([^/]+)/i.exec(url.pathname);
  if (pathMatch) {
    const decoded = safeDecode(pathMatch[1]!).trim();
    const fromPath = coordsFromParam(decoded);
    if (fromPath) {
      coords ??= fromPath;
    } else if (decoded !== "" && place == null) {
      place = decoded;
    }
  }

  return { coords, place, zoom };
}

/**
 * True when a Google Maps link carries no coordinates or place text of its
 * own — typically a `maps.app.goo.gl` share link that must be expanded first.
 */
export function needsGoogleMapsResolution(value: string): boolean {
  const parsed = parseGoogleMapsLink(value);
  return parsed != null && parsed.coords == null && parsed.place == null;
}

/**
 * What the preview should show, or null when it must not render at all:
 * no Location yet, or a link that is not Google Maps.
 */
export function googleMapsPreview(mapUrl: string, location: string): GoogleMapsPreview | null {
  const place = location.trim();
  if (place === "") return null;
  const parsed = parseGoogleMapsLink(mapUrl);
  if (parsed == null) return null;
  return {
    query: parsed.coords ?? parsed.place ?? place,
    hasNativeMarker: parsed.coords != null,
    defaultZoom: parsed.zoom ?? DEFAULT_GOOGLE_MAPS_ZOOM,
  };
}

export function clampGoogleMapsZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return DEFAULT_GOOGLE_MAPS_ZOOM;
  return Math.min(MAX_GOOGLE_MAPS_ZOOM, Math.max(MIN_GOOGLE_MAPS_ZOOM, Math.round(zoom)));
}

export function googleMapsEmbedSrc(preview: GoogleMapsPreview, zoom: number): string {
  const z = clampGoogleMapsZoom(zoom);
  return `https://maps.google.com/maps?q=${encodeURIComponent(preview.query)}&t=m&z=${z}&ie=UTF8&output=embed`;
}

/**
 * Pull the first web link out of pasted text (a Google Maps share message
 * often has the place name above the link), or null when there is none.
 */
export function firstHttpUrlInText(text: string): string | null {
  const match = /https?:\/\/[^\s<>"']+/i.exec(text);
  if (!match) return null;
  const candidate = match[0].replace(/[),.;!?\]]+$/g, "");
  return isHttpUrl(candidate) ? candidate : null;
}
