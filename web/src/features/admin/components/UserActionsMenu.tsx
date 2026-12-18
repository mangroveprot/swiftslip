/**
 * The user row's "…" menu. Edit and Remove live inside it so a row shows one
 * quiet trigger instead of two icon buttons, the same pattern the Asset
 * Inventory board uses.
 */
import { MoreHorizontal, PencilLine, Trash2 } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type UserActionsMenuProps = {
  idNumber: string;
  /** Self accounts can be edited but never removed from here. */
  isYou: boolean;
  onEdit: () => void;
  onRemove: () => void;
};

export function UserActionsMenu({ idNumber, isYou, onEdit, onRemove }: UserActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="row-menu__trigger"
          aria-label={`Actions for ${idNumber}`}
          onClick={(event) => event.stopPropagation()}
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onEdit}>
          <PencilLine className="size-4" aria-hidden="true" />
          Edit account
        </DropdownMenuItem>
        {isYou ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={onRemove}
              className="text-destructive focus:bg-destructive/10 focus:text-destructive"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove account
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
