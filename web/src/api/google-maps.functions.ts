/**
 * Client for expanding Google Maps short share links server-side.
 *
 * The endpoint lives under the Showroom Updates API (it owns the allowlisted
 * Google fetch), but the preview is shared by other boards too, so the client
 * wrapper lives here rather than importing a feature module.
 */
import { api, documentOf } from "@/lib/api-client";

/**
 * Expand a short Google Maps share link to its final place URL so the preview
 * can read the coordinates; the API only fetches Google Maps hosts.
 */
export const resolveGoogleMapsLink = async ({ data }: { data: { url: string } }) =>
  documentOf(await api.post<{ url: string }>("/showroom-updates/resolve-map-link", data));
