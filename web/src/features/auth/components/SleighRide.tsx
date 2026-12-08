/**
 * Santa's sleigh from the owner's two sprite sheets, gliding along the
 * Christmas garland.
 *
 * The scene is two layers that rebuild the 602×166 frame when laid side by
 * side: `sleigh-char.webp` (6×9 frames of 150×166, 51 of them, the sleigh and
 * mascot) on the left and `sleigh-deer.webp` (4×6 frames of 452×166, 24, the
 * three reindeer) on the right. `.xmas-sleigh` in `styles.css` slides the pair
 * across the clipped band behind the wire and bulbs over 26 s, and each layer
 * steps its own frames at 24 fps.
 *
 * The box keeps the scene's 602:166 ratio at the height the drawn sleigh had,
 * so nothing is stretched and it still fits inside the band. Decorative: the
 * parent strip is already `aria-hidden` and pointer-transparent. Reduced motion
 * parks the sleigh mid-string and holds both first frames.
 */
import { cn } from "@/lib/utils";

export function SleighRide({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0", className)}>
      {/* 602-wide scene split 150 + 452 at the old height, so 167/225 px wide. */}
      <div className="xmas-sleigh absolute top-0 left-0 h-[46px] w-[167px] sm:h-[62px] sm:w-[225px]">
        <div className="xmas-sleigh-char absolute inset-y-0 left-0 w-[24.9169%]" />
        <div className="xmas-sleigh-deer absolute inset-y-0 right-0 left-[24.9169%]" />
      </div>
    </div>
  );
}
