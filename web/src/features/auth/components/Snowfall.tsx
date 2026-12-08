/**
 * Snow over the app chooser, built from the owner's snippet.
 *
 * The markup and CSS are theirs: a `#snow` layer fixed to the viewport with
 * `pointer-events: none`, holding 45 `<i class="flake">` dots created once when
 * the layer mounts. Each flake samples their ranges — 2–6px across, 35–90%
 * opaque, 14–36s per pass, a negative start delay so the field is already
 * mid-fall, and up to ±40px of sideways drift. `styles.css` owns the `fall`
 * keyframes and the reduced-motion rest position (`top: var(--y)`), so a
 * visitor who asked for less motion still sees snow, just still.
 *
 * Everything is decoration: `aria-hidden`, no layout, no hit area. Kept to the
 * chooser only, like the garland.
 */
import type { CSSProperties } from "react";
import { useMemo } from "react";

const COUNT = 45;

/** The owner's per-flake values, sampled once per visit. */
function makeFlakes() {
  return Array.from({ length: COUNT }, () => {
    const size = 2 + Math.random() * 4;
    return {
      left: Math.random() * 100,
      size,
      opacity: 0.35 + Math.random() * 0.55,
      duration: 14 + Math.random() * 22,
      delay: -Math.random() * 30,
      dx: Math.random() * 80 - 40,
      y: Math.random() * 100,
    };
  });
}

export function Snowfall() {
  const flakes = useMemo(makeFlakes, []);

  return (
    <div id="snow" aria-hidden="true">
      {flakes.map((flake, index) => (
        <i
          key={index}
          className="flake"
          style={
            {
              left: `${flake.left}%`,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              "--dx": `${flake.dx}px`,
              "--y": `${flake.y}%`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
