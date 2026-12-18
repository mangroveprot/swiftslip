/**
 * Full-screen preview of one image, used by the Showroom photos board and the
 * profile hover card's avatar. Portaled to `<body>` above drawers and hover
 * cards (`z-[60]`) so it is never clipped; Escape or clicking the backdrop
 * closes it. Click events stop here so a card opened from a clickable table
 * row does not also trigger that row's own click action.
 */
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

type PhotoPreviewDialogProps = {
  isOpen: boolean;
  /** Name shown above the picture. */
  title: string;
  /** "Showroom photo" / "Profile photo" / … */
  subtitle?: string | undefined;
  /** The image to show; null renders the empty/loading state. */
  src: string | null;
  loading?: boolean | undefined;
  onClose: () => void;
};

export function PhotoPreviewDialog({
  isOpen,
  title,
  subtitle,
  src,
  loading = false,
  onClose,
}: PhotoPreviewDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // The caller's handler is an inline arrow; keep the key listener stable so a
  // background re-render cannot steal focus back to Close.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Keep the key away from dialogs/drawers underneath.
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [isOpen]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-black/80 p-4 backdrop-blur-sm animate-[fadeIn_.15s_ease-out]"
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${title}${subtitle ? ` — ${subtitle}` : ""}`}
    >
      <div
        className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col justify-center"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3 text-white">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{title}</p>
            {subtitle ? <p className="text-xs text-white/70">{subtitle}</p> : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            className="-mr-1 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            onClick={onClose}
            aria-label="Close photo preview"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid min-h-0 place-items-center overflow-hidden rounded-xl bg-black/30">
          {src ? (
            <img
              src={src}
              alt={`${title} — ${subtitle ?? "photo"}`}
              className="max-h-[78vh] w-auto max-w-full object-contain"
            />
          ) : (
            <div className="grid h-64 w-full place-items-center text-white/70">
              {loading ? (
                <Loader2 className="size-6 animate-spin" aria-hidden="true" />
              ) : (
                <span className="text-sm">This photo could not be loaded.</span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
