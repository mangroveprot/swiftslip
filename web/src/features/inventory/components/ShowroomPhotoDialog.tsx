/**
 * Full-size preview of one showroom picture.
 *
 * Opened from the board thumbnail and from the drawer's photo card. The board
 * only carries the signed *thumb* URL, so when a `showroomId` is given the
 * dialog asks for the full-size link once it opens and swaps it in; the thumb
 * stays as the instant placeholder.
 *
 * The visual shell lives in the shared `PhotoPreviewDialog`, the same one the
 * profile hover card uses for its avatar.
 */
import { useEffect, useState } from "react";

import { PhotoPreviewDialog } from "@/components/common/PhotoPreviewDialog";
import { getShowroomPhotos } from "@/api/showrooms.functions";

type ShowroomPhotoDialogProps = {
  isOpen: boolean;
  /** Showroom name, shown above the picture. */
  title: string;
  /** "Showroom photo" / "CCTV photo" / … */
  subtitle?: string | undefined;
  /** Instant picture: a thumb URL or a local object URL. */
  src: string | null;
  /** When set, the full-size signed URL is fetched on open. */
  showroomId?: number | undefined;
  onClose: () => void;
};

export function ShowroomPhotoDialog({
  isOpen,
  title,
  subtitle,
  src,
  showroomId,
  onClose,
}: ShowroomPhotoDialogProps) {
  const [fullSrc, setFullSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Load the full-size link once per open; the thumb is already on screen.
  useEffect(() => {
    if (!isOpen || showroomId == null) {
      setFullSrc(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getShowroomPhotos({ showroomId })
      .then((photos) => {
        if (!cancelled) setFullSrc(photos.showroom?.url ?? null);
      })
      .catch(() => {
        if (!cancelled) setFullSrc(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, showroomId]);

  return (
    <PhotoPreviewDialog
      isOpen={isOpen}
      title={title}
      subtitle={subtitle}
      src={fullSrc ?? src}
      loading={loading}
      onClose={onClose}
    />
  );
}
