/**
 * Frost feathering in from the corners of a chooser card.
 *
 * The reference is window frost: a thin, silvery rim of ice along the border
 * and feathery crystals that are densest in two corners — the top-right and the
 * bottom-left — with the middle of the card left clean white. There is no frost
 * haze, bloom or noise: the ice is only the crisp line work, so it reads as
 * glass rather than as smoke.
 *
 * It is drawn here rather than painted, so it always meets the border: the SVG
 * fills the card, the card's `overflow-hidden` trims it at the rounded corners,
 * and there is no inset gap between the ice and the edge.
 *
 * Each card gets its own seed, so the six frames are not copies of one another.
 * The geometry is generated once per seed and variant at module scope (a seeded
 * PRNG, no random on render) and merged into a handful of paths — three opacity
 * bands, a white highlight and two sizes of crystal grain — so decorated cards
 * stay cheap to paint.
 *
 * Two variants are drawn: `FRAME_DARK` is the fuller, cooler frame that reads
 * well on a dark card, and `FRAME_LIGHT` is the same frame with paler ice and
 * roughly half the crystals, because the full density turned into a grey stain
 * on a white card. Both are rendered and CSS shows one per theme (see
 * `styles.css`), so no theme detection is needed in React.
 *
 * Decoration only: `aria-hidden`, `pointer-events-none`, and it sits at `-z-10`
 * inside the card's stacking context, above the card's background but behind the
 * logo tile and text. The card needs `relative isolate overflow-hidden`; it adds
 * no size, so the grid geometry and hover lift are unchanged.
 */

const W = 240;
const H = 174;

/** One merged stroke group: everything that shares a width and opacity. */
type Band = { d: string; width: number; opacity: number };

/** The whole frame for one seed. */
type FrostArt = { bands: Band[]; white: string; specks: Band[] };

/** One density and palette preset. */
type FrostVariant = {
  id: "dark" | "light";
  /** The ice colour shared by the three opacity bands. */
  ice: string;
  bands: { width: number; opacity: number }[];
  specks: { width: number; opacity: number }[];
  whiteWidth: number;
  whiteOpacity: number;
  /** Needles per frond: base count plus a random extra up to `[1] - 1`. */
  needles: [number, number];
  cornerFeathers: number;
  topA: number;
  topB: number;
  bottomA: number;
  bottomB: number;
  quiet: number;
  rimX: number;
  rimY: number;
  speckCount: number;
};

/** The fuller frame for dark cards: cooler ice, denser crystal growth. */
const FRAME_DARK: FrostVariant = {
  id: "dark",
  ice: "152,174,191",
  bands: [
    { width: 0.3, opacity: 0.06 },
    { width: 0.36, opacity: 0.1 },
    { width: 0.42, opacity: 0.15 },
  ],
  specks: [
    { width: 0.4, opacity: 0.2 },
    { width: 0.65, opacity: 0.3 },
  ],
  whiteWidth: 0.14,
  whiteOpacity: 0.26,
  needles: [9, 5],
  cornerFeathers: 4,
  topA: 9,
  topB: 7,
  bottomA: 8,
  bottomB: 6,
  quiet: 3,
  rimX: 10,
  rimY: 7,
  speckCount: 260,
};

/** The quiet frame for light cards: paler ice, half the crystals, no stain. */
const FRAME_LIGHT: FrostVariant = {
  id: "light",
  ice: "170,196,214",
  bands: [
    { width: 0.26, opacity: 0.08 },
    { width: 0.32, opacity: 0.13 },
    { width: 0.38, opacity: 0.2 },
  ],
  specks: [
    { width: 0.4, opacity: 0.14 },
    { width: 0.65, opacity: 0.22 },
  ],
  whiteWidth: 0.14,
  whiteOpacity: 0.26,
  needles: [6, 3],
  cornerFeathers: 3,
  topA: 6,
  topB: 4,
  bottomA: 5,
  bottomB: 3,
  quiet: 2,
  rimX: 8,
  rimY: 5,
  speckCount: 160,
};

const segment = (x1: number, y1: number, x2: number, y2: number) =>
  `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`;

/**
 * Builds one frost frame.
 *
 * Fronds carry the corners: a curved spine with many fine paired needles and
 * the odd fork, which reads as frost feather. Short rim growths and a little
 * crystal grain soften the edges in between.
 */
function buildFrost(seedInit: number, variant: FrostVariant): FrostArt {
  let seed = seedInit;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const r = (a: number, b: number) => a + rnd() * (b - a);

  const buckets = new Map<number, string[]>();
  let white = "";
  const add = (d: string, strength: number) => {
    const index = Math.min(variant.bands.length - 1, Math.floor(strength * 3));
    const bucket = buckets.get(index);
    if (bucket) bucket.push(d);
    else buckets.set(index, [d]);
    white += d;
  };

  function frond(x: number, y: number, angle: number, length: number, strength: number) {
    const bend = r(-0.5, 0.5);
    const steps = 16;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = angle + bend * t;
      pts.push([x + Math.cos(a) * length * t, y + Math.sin(a) * length * t]);
    }
    for (let i = 0; i < steps; i++) {
      const from = pts[i] ?? [x, y];
      const to = pts[i + 1] ?? [x, y];
      add(segment(from[0], from[1], to[0], to[1]), strength);
    }

    const count = variant.needles[0] + Math.floor(rnd() * variant.needles[1]);
    for (let n = 0; n < count; n++) {
      const t = 0.06 + (n / count) * 0.88;
      const [px, py] = pts[Math.min(steps, Math.round(t * steps))] ?? [x, y];
      const a = angle + bend * t;
      const needle = (1 - t) * length * r(0.3, 0.52) + 1;
      for (const side of [-1, 1]) {
        const na = a + side * r(0.6, 1.1);
        const ex = px + Math.cos(na) * needle;
        const ey = py + Math.sin(na) * needle;
        add(segment(px, py, ex, ey), strength * r(0.55, 0.95));
        if (needle > 2.5 && rnd() > 0.35) {
          const ta = na + side * r(0.35, 0.75);
          add(
            segment(
              ex,
              ey,
              ex + Math.cos(ta) * needle * r(0.25, 0.45),
              ey + Math.sin(ta) * needle * r(0.25, 0.45),
            ),
            strength * r(0.35, 0.65),
          );
        }
      }
    }
  }

  /** A tiny rim growth for the frosty lining between the corners. */
  function rim(x: number, y: number, angle: number, length: number, strength: number) {
    const steps = 3;
    const pts: Array<[number, number]> = [[x, y]];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const a = angle + r(-0.6, 0.6) * t;
      pts.push([x + Math.cos(a) * length * t, y + Math.sin(a) * length * t]);
    }
    for (let i = 0; i < steps; i++) {
      const from = pts[i] ?? [x, y];
      const to = pts[i + 1] ?? [x, y];
      add(segment(from[0], from[1], to[0], to[1]), strength);
    }
  }

  /** A small six-armed snowflake, for the two busy corners. */
  function flake(x: number, y: number, radius: number, strength: number) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + r(-0.2, 0.2);
      add(segment(x, y, x + Math.cos(a) * radius, y + Math.sin(a) * radius), strength);
      for (const side of [-1, 1]) {
        const na = a + side * 0.6;
        const sx = x + Math.cos(a) * radius * 0.45;
        const sy = y + Math.sin(a) * radius * 0.45;
        add(
          segment(sx, sy, sx + Math.cos(na) * radius * 0.4, sy + Math.sin(na) * radius * 0.4),
          strength * 0.7,
        );
      }
    }
  }

  // Feathers growing inward from the rounded corners, so the ice follows the
  // corner instead of leaving a bare notch there.
  const R = 10;
  const cornerFeathers = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i < variant.cornerFeathers; i++) {
      const a = a0 + r(0.06, 0.94) * (a1 - a0);
      const px = cx + Math.cos(a) * (R - 0.6);
      const py = cy + Math.sin(a) * (R - 0.6);
      const inward = Math.atan2(cy - py, cx - px) + r(-1.1, 1.1);
      frond(px, py, inward, r(5, 11), r(0.36, 0.55));
    }
  };
  cornerFeathers(W - R, R, -Math.PI / 2, 0);
  cornerFeathers(R, H - R, Math.PI / 2, Math.PI);

  // Top-right: the loudest corner.
  for (let i = 0; i < variant.topA; i++) {
    frond(W - r(2, 78), r(1, 3), Math.PI / 2 + r(-0.95, 0.35), r(8, 24), r(0.4, 0.7));
  }
  for (let i = 0; i < variant.topB; i++) {
    frond(W - r(1, 3), r(2, 56), Math.PI + r(-0.35, 0.95), r(8, 22), r(0.38, 0.64));
  }
  flake(W - r(18, 30), r(16, 30), r(2.6, 4.4), 0.5);
  flake(W - r(34, 44), r(10, 20), r(1.8, 3), 0.34);
  if (variant.id === "dark") {
    flake(W - r(58, 70), r(8, 16), r(1.4, 2.6), 0.24);
  }

  // Bottom-left: the second corner.
  for (let i = 0; i < variant.bottomA; i++) {
    frond(r(2, 68), H - r(1, 3), -Math.PI / 2 + r(-0.35, 0.95), r(8, 24), r(0.38, 0.66));
  }
  for (let i = 0; i < variant.bottomB; i++) {
    frond(r(1, 3), H - r(2, 52), r(-0.95, 0.35), r(8, 22), r(0.36, 0.62));
  }
  flake(r(14, 26), H - r(16, 28), r(2.2, 3.8), 0.44);

  // The quiet corners: only a hint.
  for (let i = 0; i < variant.quiet; i++) {
    frond(r(6, 36), r(1, 3), Math.PI / 2 + r(-0.5, 0.6), r(4, 10), r(0.2, 0.35));
    frond(r(1, 3), r(6, 32), r(-0.6, 0.5), r(4, 10), r(0.2, 0.35));
    frond(W - r(6, 36), H - r(1, 3), -Math.PI / 2 + r(-0.6, 0.5), r(4, 10), r(0.2, 0.35));
    frond(W - r(1, 3), H - r(6, 32), Math.PI + r(-0.5, 0.6), r(4, 10), r(0.2, 0.35));
  }

  // A light lining all the way round, thicker on the top edge.
  for (let i = 0; i < variant.rimX; i++) {
    const x = r(6, W - 6);
    const w = Math.min(Math.max((x - 40) / (W - 70), 0), 1);
    rim(x, r(1, 3), Math.PI / 2 + r(-0.7, 0.7), r(3, 7) * (0.7 + 0.5 * w), r(0.26, 0.44));
    rim(x, H - r(1, 3), -Math.PI / 2 + r(-0.7, 0.7), r(3, 7), r(0.26, 0.44));
  }
  for (let i = 0; i < variant.rimY; i++) {
    rim(r(1, 3), r(6, H - 6), r(-0.7, 0.7), r(3, 7), r(0.26, 0.44));
    rim(W - r(1, 3), r(6, H - 6), Math.PI + r(-0.7, 0.7), r(3, 7), r(0.26, 0.44));
  }
  flake(W - r(70, 90), r(8, 16), r(1.6, 2.6), 0.22);
  flake(W - r(100, 116), r(8, 16), r(1.4, 2.2), 0.18);

  // Crystal grain, only near the edge.
  const specks = new Map<number, string[]>();
  for (let i = 0; i < variant.speckCount; i++) {
    const edge = Math.floor(rnd() * 4);
    const d = Math.pow(rnd(), 2.6) * 9 + 0.4;
    let x: number;
    let y: number;
    if (edge === 0) {
      x = r(1, W - 1);
      y = d;
    } else if (edge === 1) {
      x = r(1, W - 1);
      y = H - d;
    } else if (edge === 2) {
      x = d;
      y = r(1, H - 1);
    } else {
      x = W - d;
      y = r(1, H - 1);
    }
    const index = rnd() > 0.5 ? 1 : 0;
    const dot = `M${x.toFixed(1)} ${y.toFixed(1)}h0.01`;
    const bucket = specks.get(index);
    if (bucket) bucket.push(dot);
    else specks.set(index, [dot]);
  }

  return {
    bands: variant.bands.map((band, i) => ({ d: buckets.get(i)?.join("") ?? "", ...band })),
    white,
    specks: variant.specks.map((band, i) => ({ d: specks.get(i)?.join("") ?? "", ...band })),
  };
}

const CACHE = new Map<string, FrostArt>();
const artFor = (seed: number, variant: FrostVariant) => {
  const key = `${seed}:${variant.id}`;
  const cached = CACHE.get(key);
  if (cached) return cached;
  const art = buildFrost(seed, variant);
  CACHE.set(key, art);
  return art;
};

/** One variant's layer: the crystals plus the white crystal speckles. */
function Frame({
  className,
  art,
  variant,
  soft,
}: {
  className: string;
  art: FrostArt;
  variant: FrostVariant;
  soft: string;
}) {
  return (
    <g className={className}>
      <g className="frost-bands" filter={soft} strokeLinecap="round" fill="none">
        {art.bands.map((band, i) => (
          <path
            key={i}
            d={band.d}
            stroke={`rgba(${variant.ice},${band.opacity})`}
            strokeWidth={band.width}
          />
        ))}
        <path
          d={art.white}
          stroke={`rgba(255,255,255,${variant.whiteOpacity})`}
          strokeWidth={variant.whiteWidth}
        />
      </g>

      <g className="frost-specks" fill="none" strokeLinecap="round" stroke="rgba(255,255,255,0.9)">
        {art.specks.map((band, i) => (
          <path key={i} d={band.d} strokeWidth={band.width} opacity={band.opacity} />
        ))}
      </g>
    </g>
  );
}

export function FrostFrame({ seed }: { seed: number }) {
  const uid = `frost${seed}`;
  const dark = artFor(seed, FRAME_DARK);
  const light = artFor(seed, FRAME_LIGHT);
  const soft = `url(#${uid}-soft)`;
  const haze = `url(#${uid}-haze)`;

  return (
    <span
      aria-hidden="true"
      className="frost-frame pointer-events-none absolute inset-0 -z-10 select-none"
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-full w-full">
        <defs>
          <filter id={`${uid}-soft`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="0.08" />
          </filter>
          <filter id={`${uid}-haze`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <mask id={`${uid}-edge`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
            <rect width={W} height={H} fill="#fff" />
            <rect x="8" y="8" width={W - 16} height={H - 16} rx="8" fill="#000" filter={haze} />
          </mask>
        </defs>

        <Frame className="frost-full" art={dark} variant={FRAME_DARK} soft={soft} />
        <Frame className="frost-sparse" art={light} variant={FRAME_LIGHT} soft={soft} />
      </svg>
    </span>
  );
}
