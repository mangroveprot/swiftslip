/**
 * The shared Google Maps preview used by the Showroom Updates drawer and the
 * Asset Inventory linked-showroom picker. Keeping it (and `lib/google-maps`)
 * in one place means map behaviour and visuals change for both boards at once.
 *
 * It only mounts for a Google Maps link with a Location to fall back on; the
 * parent renders it conditionally so an absent preview leaves no empty gap.
 * The embed is Google's own iframe, at least 200px tall because Google disables
 * dragging on smaller embeds — that is what makes the preview pannable. Our
 * small Open in Maps, recenter and zoom controls sit on top in the same places
 * as the rest of the drawer; the control stack also covers Google's fullscreen
 * button, which only appears once the embed is tall enough to drag.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LocateFixed, Minus, Plus } from "lucide-react";

import { resolveGoogleMapsLink } from "@/api/google-maps.functions";
import { GoogleMapsIcon } from "./GoogleMapsIcon";

import {
  googleMapsEmbedSrc,
  googleMapsPreview,
  isGoogleMapsUrl,
  MAX_GOOGLE_MAPS_ZOOM,
  MIN_GOOGLE_MAPS_ZOOM,
  needsGoogleMapsResolution,
  type GoogleMapsPreview,
} from "@/lib/google-maps";

type GoogleMapPreviewProps = {
  mapUrl: string;
  location: string;
  /** Cached expansion of `mapUrl` from the saved row, when available. */
  resolvedMapUrl?: string | null;
};

export function GoogleMapPreview({
  mapUrl,
  location,
  resolvedMapUrl = null,
}: GoogleMapPreviewProps) {
  const url = mapUrl.trim();
  const place = location.trim();
  const cached = resolvedMapUrl?.trim() ?? "";
  const cachedResolvedUrl = cached !== "" && isGoogleMapsUrl(cached) ? cached : null;
  // Short share links hide the coordinates behind a redirect; use the saved
  // expansion when present, otherwise ask the API to expand the link. Without
  // this, Google geocodes the typed address and can land in the wrong spot.
  const needsResolution =
    cachedResolvedUrl == null &&
    place !== "" &&
    isGoogleMapsUrl(url) &&
    needsGoogleMapsResolution(url);
  const resolveQuery = useQuery({
    queryKey: ["showroom-updates", "map-link", url],
    queryFn: () => resolveGoogleMapsLink({ data: { url } }),
    enabled: needsResolution,
    staleTime: Infinity,
    retry: false,
  });
  const preview = useMemo(
    () => googleMapsPreview(cachedResolvedUrl ?? resolveQuery.data?.url ?? url, place),
    [cachedResolvedUrl, resolveQuery.data?.url, url, place],
  );
  if (place === "") return null;
  if (needsResolution && resolveQuery.isPending) {
    return <MapPreviewSkeleton label={`Loading map preview for ${place}`} />;
  }
  if (preview == null) return null;
  return (
    <MapPreviewBody
      key={`${url}\u0000${preview.query}\u0000${preview.defaultZoom}`}
      preview={preview}
      mapUrl={url}
      location={place}
    />
  );
}

const CONTROL_BUTTON =
  "flex h-8 w-full items-center justify-center text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#ea6a2e] disabled:cursor-not-allowed disabled:opacity-40";

/** Muted blocks shaped like the real map, pin and two control groups. */
function MapSkeletonShapes() {
  // `foreground/20`, not /10: in dark mode `bg-muted` sits only a hair above the
  // card, so the lighter shapes disappeared into the map box.
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 animate-pulse">
      <span className="absolute top-2 right-2 h-8 w-28 rounded-full bg-foreground/20" />
      <span className="absolute top-1/2 left-1/2 h-10 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/20" />
      <span className="absolute right-2 bottom-4 h-24 w-12 rounded-full bg-foreground/20" />
    </div>
  );
}

function MapPreviewSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="relative h-52 w-full overflow-hidden rounded-xl border border-border bg-muted shadow-xs"
    >
      <MapSkeletonShapes />
    </div>
  );
}

function MapPreviewBody({
  preview,
  mapUrl,
  location,
}: {
  preview: GoogleMapsPreview;
  mapUrl: string;
  location: string;
}) {
  const [zoom, setZoom] = useState(preview.defaultZoom);
  const [recenter, setRecenter] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const src = googleMapsEmbedSrc(preview, zoom);
  const canZoomIn = zoom < MAX_GOOGLE_MAPS_ZOOM;
  const canZoomOut = zoom > MIN_GOOGLE_MAPS_ZOOM;

  return (
    <div
      role="group"
      aria-label={`Google Maps preview for ${location}`}
      className="relative h-52 w-full overflow-hidden rounded-xl border border-border bg-muted shadow-xs"
    >
      {!loaded ? (
        <div
          role="status"
          aria-label={`Loading map preview for ${location}`}
          className="absolute inset-0 z-20 bg-muted"
        >
          <MapSkeletonShapes />
        </div>
      ) : null}

      <iframe
        key={`${preview.query}|${zoom}|${recenter}`}
        title={`Google Maps preview for ${location}`}
        src={src}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        onLoad={() => setLoaded(true)}
        className="absolute inset-0 h-full w-full border-0"
      />

      {/* Google draws the marker inside the iframe for coordinate queries, so it
          pans with the map. Do not overlay a centred pin: it stays fixed to the
          drawer while the map moves underneath it. */}
      {loaded ? (
        <>
          <a
            href={mapUrl}
            target="_blank"
            rel="noreferrer"
            title="Open in Google Maps"
            className="absolute top-2 right-2 z-10 inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card/95 px-2.5 text-[11px] font-semibold text-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ea6a2e]"
          >
            <GoogleMapsIcon className="h-4 w-auto shrink-0" />
            Open in Maps
          </a>

          <div className="absolute right-2 bottom-4 z-10 flex w-12 flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card/95 shadow-sm">
            <button
              type="button"
              aria-label="Recenter map on location"
              title="Recenter map on location"
              onClick={() => {
                setZoom(preview.defaultZoom);
                setRecenter((count) => count + 1);
                setLoaded(false);
              }}
              className={CONTROL_BUTTON}
            >
              <LocateFixed className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              disabled={!canZoomIn}
              onClick={() => {
                setZoom((value) => Math.min(MAX_GOOGLE_MAPS_ZOOM, value + 1));
                setLoaded(false);
              }}
              className={CONTROL_BUTTON}
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              disabled={!canZoomOut}
              onClick={() => {
                setZoom((value) => Math.max(MIN_GOOGLE_MAPS_ZOOM, value - 1));
                setLoaded(false);
              }}
              className={CONTROL_BUTTON}
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
