/**
 * The Google Maps pin, in its four colours.
 *
 * Drawn inline rather than pasted as a raster so it stays crisp at the 16 px
 * size the Location field uses, and so the app carries no extra image request.
 * The viewBox is the icon's own 256 × 367; callers size it by height
 * (`h-4 w-auto`) and the width follows.
 */
export function GoogleMapsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 367" className={className} aria-hidden="true" focusable="false">
      <path
        fill="#34a853"
        d="M70.585 271.865a371 371 0 0 1 28.911 42.642c7.374 13.982 10.448 23.463 15.837 40.31 3.305 9.308 6.292 12.086 12.714 12.086 6.998 0 10.173-4.726 12.626-12.035 5.094-15.91 9.091-28.052 15.397-39.525 12.374-22.15 27.75-41.833 42.858-60.75 4.09-5.354 30.534-36.545 42.439-61.156 0 0 14.632-27.035 14.632-64.792 0-35.318-14.43-59.813-14.43-59.813l-41.545 11.126-25.23 66.451-6.242 9.163-1.248 1.66-1.66 2.078-2.914 3.319-4.164 4.163-22.467 18.304-56.17 32.432z"
      />
      <path
        fill="#fbbc04"
        d="M12.612 188.892c13.709 31.313 40.145 58.839 58.031 82.995l95.001-112.534s-13.384 17.504-37.662 17.504c-27.043 0-48.89-21.595-48.89-48.825 0-18.673 11.234-31.501 11.234-31.501l-64.489 17.28z"
      />
      <path
        fill="#4285f4"
        d="M166.705 5.787c31.552 10.173 58.558 31.53 74.893 63.023l-75.925 90.478s11.234-13.06 11.234-31.617c0-27.864-23.463-48.68-48.81-48.68-23.969 0-37.735 17.475-37.735 17.475v-57z"
      />
      <path
        fill="#1a73e8"
        d="M30.015 45.765C48.86 23.218 82.02 0 127.736 0c22.18 0 38.89 5.823 38.89 5.823L90.29 96.516H36.205z"
      />
      <path
        fill="#ea4335"
        d="M12.612 188.892S0 164.194 0 128.414c0-33.817 13.146-63.377 30.015-82.649l60.318 50.759z"
      />
    </svg>
  );
}

/**
 * The single-colour red pin used when a saved link is Google Maps and in the
 * map preview. Kept separate from the four-colour Google mark so the field and
 * preview can show the quiet red pin the design calls for.
 */
export function RedMapPin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path
        fill="#ea4335"
        d="M12 2.25c-3.87 0-7 3.13-7 7 0 5.1 6.3 11.72 6.57 11.98a.6.6 0 0 0 .86 0C12.7 20.97 19 14.35 19 9.25c0-3.87-3.13-7-7-7Z"
      />
      <circle cx="12" cy="9.25" r="2.5" fill="#fff" />
    </svg>
  );
}
