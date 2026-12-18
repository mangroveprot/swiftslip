import { describe, expect, it } from "vitest";

import {
  clampGoogleMapsZoom,
  DEFAULT_GOOGLE_MAPS_ZOOM,
  firstHttpUrlInText,
  googleMapsEmbedSrc,
  googleMapsPreview,
  isGoogleMapsUrl,
  MAX_GOOGLE_MAPS_ZOOM,
  MIN_GOOGLE_MAPS_ZOOM,
  needsGoogleMapsResolution,
} from "./google-maps";

const LOCATION = "1982-P, 02, Northern Poblacion, Calamba, Mis Occ";

describe("isGoogleMapsUrl", () => {
  it("accepts Google Maps links from web and share domains", () => {
    expect(isGoogleMapsUrl("https://www.google.com/maps/place/Calamba/@8.558,123.642,17z")).toBe(
      true,
    );
    expect(isGoogleMapsUrl("https://maps.google.com/?q=Calamba")).toBe(true);
    expect(isGoogleMapsUrl("https://maps.app.goo.gl/abc123")).toBe(true);
    expect(isGoogleMapsUrl("https://goo.gl/maps/abc123")).toBe(true);
    expect(isGoogleMapsUrl("https://www.google.com.ph/maps/search/Calamba")).toBe(true);
  });

  it("rejects other links, plain Google searches and non-links", () => {
    expect(isGoogleMapsUrl("https://waze.com/ul/abc")).toBe(false);
    expect(isGoogleMapsUrl("https://www.google.com/search?q=Calamba")).toBe(false);
    expect(isGoogleMapsUrl("https://goo.gl/notmaps")).toBe(false);
    expect(isGoogleMapsUrl("Calamba, Mis Occ")).toBe(false);
    expect(isGoogleMapsUrl("")).toBe(false);
  });
});

describe("googleMapsPreview", () => {
  it("uses coordinates and zoom from a full Google Maps place link", () => {
    expect(
      googleMapsPreview(
        "https://www.google.com/maps/place/Mun.+of+Calamba/@8.5581,123.6422,17z/data=!3m1!4b1",
        LOCATION,
      ),
    ).toEqual({
      query: "8.5581,123.6422",
      hasNativeMarker: true,
      defaultZoom: 17,
    });
  });

  it("reads coordinates from data and query parameters too", () => {
    expect(
      googleMapsPreview(
        "https://www.google.com/maps/place/Calamba/data=!4m2!3d8.5581!4d123.6422",
        LOCATION,
      ),
    ).toMatchObject({ query: "8.5581,123.6422", hasNativeMarker: true });
    expect(googleMapsPreview("https://maps.google.com/?q=8.5581,123.6422&z=12", LOCATION)).toEqual({
      query: "8.5581,123.6422",
      hasNativeMarker: true,
      defaultZoom: 12,
    });
  });

  it("falls back to the typed location for a short share link", () => {
    expect(googleMapsPreview("https://maps.app.goo.gl/abc123", LOCATION)).toEqual({
      query: LOCATION,
      hasNativeMarker: false,
      defaultZoom: DEFAULT_GOOGLE_MAPS_ZOOM,
    });
  });

  it("reads coordinates from the expanded short-link target", () => {
    expect(
      googleMapsPreview(
        "https://www.google.com/maps/place/PEARTH+LENDING+CORPORATION/data=!4m7!3m6!1s0x325386a5469a647d:0xe7cb732b95780de5!8m2!3d8.2430188!4d122.9991586!16s%2Fg%2F11krpry4h1?entry=tts",
        "Sector 1, Brgy. Ramon Magsaysay, Sindangan, ZDN",
      ),
    ).toEqual({
      query: "8.2430188,122.9991586",
      hasNativeMarker: true,
      defaultZoom: DEFAULT_GOOGLE_MAPS_ZOOM,
    });
  });

  it("uses a place name from a link when there are no coordinates", () => {
    expect(
      googleMapsPreview("https://www.google.com/maps/search/Mun.+of+Calamba", LOCATION),
    ).toEqual({
      query: "Mun. of Calamba",
      hasNativeMarker: false,
      defaultZoom: DEFAULT_GOOGLE_MAPS_ZOOM,
    });
  });

  it("hides the preview when there is no location yet", () => {
    expect(googleMapsPreview("https://maps.app.goo.gl/abc123", "   ")).toBeNull();
    expect(googleMapsPreview("https://www.google.com/maps/@8.558,123.642,17z", "")).toBeNull();
  });

  it("hides the preview when the link is not Google Maps", () => {
    expect(googleMapsPreview("https://waze.com/ul/abc", LOCATION)).toBeNull();
    expect(googleMapsPreview("", LOCATION)).toBeNull();
  });
});

describe("needsGoogleMapsResolution", () => {
  it("flags short share links but not links that already carry a pin or place", () => {
    expect(needsGoogleMapsResolution("https://maps.app.goo.gl/y75qMERFXWv3mLmc7")).toBe(true);
    expect(needsGoogleMapsResolution("https://goo.gl/maps/abc123")).toBe(true);
    expect(
      needsGoogleMapsResolution("https://www.google.com/maps/place/Calamba/@8.558,123.642,17z"),
    ).toBe(false);
    expect(needsGoogleMapsResolution("https://maps.google.com/?q=8.558,123.642")).toBe(false);
    expect(needsGoogleMapsResolution("https://www.google.com/maps/search/Calamba")).toBe(false);
    expect(needsGoogleMapsResolution("https://waze.com/ul/abc")).toBe(false);
  });
});

describe("embed URL and zoom", () => {
  it("builds an embed URL with an encoded query and clamped zoom", () => {
    const preview = googleMapsPreview("https://maps.app.goo.gl/abc", LOCATION)!;
    expect(googleMapsEmbedSrc(preview, 99)).toBe(
      `https://maps.google.com/maps?q=${encodeURIComponent(LOCATION)}&t=m&z=${MAX_GOOGLE_MAPS_ZOOM}&ie=UTF8&output=embed`,
    );
    expect(googleMapsEmbedSrc(preview, -4)).toContain(`&z=${MIN_GOOGLE_MAPS_ZOOM}&`);
    expect(clampGoogleMapsZoom(Number.NaN)).toBe(DEFAULT_GOOGLE_MAPS_ZOOM);
  });
});

describe("firstHttpUrlInText", () => {
  it("finds a link inside a pasted share message and trims trailing punctuation", () => {
    expect(firstHttpUrlInText("Mun. of Calamba\nhttps://maps.app.goo.gl/abc123.")).toBe(
      "https://maps.app.goo.gl/abc123",
    );
    expect(firstHttpUrlInText("just a location, no link")).toBeNull();
  });
});
