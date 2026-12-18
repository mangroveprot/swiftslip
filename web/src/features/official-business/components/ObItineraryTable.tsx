import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Loader2, PencilLine, Sparkles, Trash, X } from "lucide-react";

import { writeObPurpose } from "@/api/official-business.functions";
import { AiMascot } from "@/components/common/AiMascot";
import { PlaceChips, PlaceSuggestions } from "@/components/common/PlaceChips";
import { friendlyError, toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  obDepartureDisplay,
  obDepartureInputTime,
  obDepartureRowIndex,
  obReturnDisplay,
  obReturnInputTime,
  obReturnRowIndex,
} from "@/features/official-business/lib/time-of-display";
import type { ObHrFields } from "@swiftslip/shared/hr";
import type { ObEntry } from "@swiftslip/shared/types";

import { ObHint, ObSection, Req } from "./ObSection";

const EMPTY_ROW: Omit<ObEntry, "idx"> = {
  from_place: "",
  to_place: "",
  purpose: "",
  time_departure: "",
  time_return: "",
};

const FIELD_INPUT =
  "h-10 w-full rounded-md border-0 bg-muted px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:text-muted-foreground";
const FIELD_LABEL = "mb-1.5 block text-[13px] font-medium text-foreground/70";

export function ObItineraryTable({
  rows,
  setRows,
  canEdit,
  busy,
  placeOptions,
  invalid,
  hints,
  hr,
  dateOfOb,
}: {
  rows: ObEntry[];
  setRows: (rows: ObEntry[]) => void;
  canEdit: boolean;
  busy: boolean;
  /** Destinations already used on other OB forms, offered as suggestions. */
  placeOptions: string[];
  /** Required cells the submit check found empty (from shared `ob-required`). */
  invalid?: ReadonlySet<string> | undefined;
  /** `key â†’ instruction` for the red line under each of those cells. */
  hints?: Readonly<Record<string, string>> | undefined;
  /** HR's sign-off columns, so the employee sees the actual times HR recorded. */
  hr?: Partial<ObHrFields> | null | undefined;
  /** The form's Date of OB, used by the shared return display rule. */
  dateOfOb?: string | null | undefined;
}) {
  const [confirming, setConfirming] = useState<number | null>(null);
  // Which time input is focused. While focused, a blank cell shows its native
  // empty state so the employee can type; on blur the HR-recorded value returns.
  const [focusedTime, setFocusedTime] = useState<string | null>(null);

  // The same row selection the printed preview uses, so the "HR recorded" line
  // appears beside the stop that actually carries each signed leg.
  const departureRow = obDepartureRowIndex(rows);
  const returnRow = obReturnRowIndex(rows);

  // An editable form always shows at least one stop row, like the paper sheet.
  // Saved forms can have an empty itinerary (no rows in the database), so seed
  // a blank one whenever the list is empty instead of making the employee click
  // Add stop before they can type anything. Read-only views keep the empty state.
  const displayRows = canEdit && rows.length === 0 ? [{ idx: 0, ...EMPTY_ROW }] : rows;
  useEffect(() => {
    if (canEdit && rows.length === 0) setRows([{ idx: 0, ...EMPTY_ROW }]);
  }, [canEdit, rows.length, setRows]);

  function reindex(next: Omit<ObEntry, "idx">[]): ObEntry[] {
    return next.map((r, idx) => ({ idx, ...r }));
  }

  function update(idx: number, patch: Partial<ObEntry>) {
    setRows(displayRows.map((r) => (r.idx === idx ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setRows([...displayRows, { idx: displayRows.length, ...EMPTY_ROW }]);
  }

  function removeRow(idx: number) {
    setConfirming(null);
    setRows(reindex(displayRows.filter((r) => r.idx !== idx)));
  }

  return (
    <ObSection
      title="Itinerary / Destination"
      action={
        canEdit ? (
          <button type="button" className="btn btn-outline" disabled={busy} onClick={addRow}>
            Add stop
          </button>
        ) : null
      }
    >
      <div className={displayRows.length > 1 ? "space-y-6" : ""}>
        {displayRows.length === 0 ? (
          <div>
            <div
              className={cn(
                "rounded-lg border border-dashed bg-background/50 px-4 py-8 text-center text-sm text-muted-foreground",
                invalid?.has("entries") && "border-destructive/70 text-destructive",
              )}
              aria-invalid={invalid?.has("entries") || undefined}
            >
              No stops yet. Click â€œAdd stopâ€ to add the first destination.
            </div>
            <ObHint text={hints?.["entries"]} />
          </div>
        ) : (
          displayRows.map((row, i) => {
            const showHeader = displayRows.length > 1;
            const bad = (column: keyof ObEntry) =>
              invalid?.has(`entry:${row.idx}:${column}`) ?? false;
            const hintFor = (column: keyof ObEntry) => hints?.[`entry:${row.idx}:${column}`];
            const departureDisplay = obDepartureDisplay(row, {
              hr,
              isDepartureRow: i === departureRow,
            });
            const returnDisplay = obReturnDisplay(row, {
              hr,
              isReturnRow: i === returnRow,
              dateOfOb,
            });
            // HR's actual time is shown beside the input only when the employee
            // left the planned cell blank. A typed time always wins and already
            // shows in the input, so the extra line would just repeat it.
            const hrDepartureTime =
              i === departureRow && !row.time_departure.trim() ? departureDisplay.time : "";
            const hrReturnTime =
              i === returnRow && !row.time_return.trim() ? returnDisplay.time : "";
            // The same value inside the native time input. It yields to the
            // employee's own typing and disappears while the field is focused.
            const departureInput =
              i === departureRow && !row.time_departure.trim() ? obDepartureInputTime(hr) : "";
            const returnInput =
              i === returnRow && !row.time_return.trim() ? obReturnInputTime(hr) : "";
            return (
              <div
                key={row.idx}
                className={
                  i > 0
                    ? "border-t pt-5 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
                    : "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
                }
              >
                {showHeader ? (
                  <div className="mb-3 flex min-h-7 flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">Stop {i + 1}</p>
                    {canEdit ? (
                      confirming === row.idx ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">Remove this stop?</span>
                          <button
                            type="button"
                            className="btn h-7 bg-destructive px-3 text-xs text-destructive-foreground hover:bg-destructive/90"
                            disabled={busy}
                            onClick={() => removeRow(row.idx)}
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            className="btn h-7 bg-muted px-3 text-xs text-foreground hover:bg-muted/70"
                            onClick={() => setConfirming(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn size-7 p-0 text-muted-foreground hover:text-destructive"
                          disabled={busy}
                          aria-label={`Remove stop ${i + 1}`}
                          title="Remove stop"
                          onClick={() => setConfirming(row.idx)}
                        >
                          <Trash className="size-4" aria-hidden="true" />
                        </button>
                      )
                    ) : null}
                  </div>
                ) : null}

                <div className="space-y-4">
                  <div className="grid gap-4 @md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                    <div className="block">
                      <span className={FIELD_LABEL}>
                        From
                        <Req />
                      </span>
                      <PlaceInput
                        value={row.from_place}
                        options={placeOptions}
                        disabled={!canEdit}
                        invalid={bad("from_place")}
                        hint={hintFor("from_place")}
                        ariaLabel="From"
                        placeholder="Where you leave from"
                        onChange={(v) => update(row.idx, { from_place: v })}
                      />
                    </div>

                    <div>
                      <span className={FIELD_LABEL}>
                        To
                        <Req />
                      </span>
                      <PlaceChips
                        id={`ob-to-place-${row.idx}`}
                        value={row.to_place}
                        options={placeOptions}
                        disabled={!canEdit}
                        invalid={bad("to_place")}
                        hint={hintFor("to_place")}
                        onChange={(v) => update(row.idx, { to_place: v })}
                      />
                    </div>
                  </div>

                  <PurposeField
                    value={row.purpose}
                    disabled={!canEdit}
                    invalid={bad("purpose")}
                    hint={hintFor("purpose")}
                    onChange={(v) => update(row.idx, { purpose: v })}
                  />

                  <div className="grid items-start gap-4 @md:grid-cols-2">
                    <label className="block">
                      <span className={FIELD_LABEL}>Time of departure (optional)</span>
                      <input
                        id={`ob-departure-${row.idx}`}
                        name={`ob_departure_${row.idx}`}
                        type="time"
                        className={FIELD_INPUT}
                        disabled={!canEdit}
                        value={
                          row.time_departure ||
                          (focusedTime === `departure-${row.idx}` ? "" : departureInput)
                        }
                        aria-label="Time of departure"
                        onFocus={() => setFocusedTime(`departure-${row.idx}`)}
                        onBlur={() => setFocusedTime(null)}
                        onChange={(ev) => update(row.idx, { time_departure: ev.target.value })}
                      />
                      {hrDepartureTime ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          HR recorded:{" "}
                          <span className="font-medium text-foreground">{hrDepartureTime}</span>
                        </span>
                      ) : null}
                    </label>
                    <label className="block">
                      <span className={FIELD_LABEL}>Time of return (optional)</span>
                      <input
                        id={`ob-return-${row.idx}`}
                        name={`ob_return_${row.idx}`}
                        type="time"
                        className={FIELD_INPUT}
                        disabled={!canEdit}
                        value={
                          row.time_return ||
                          (focusedTime === `return-${row.idx}` ? "" : returnInput)
                        }
                        aria-label="Time of return"
                        onFocus={() => setFocusedTime(`return-${row.idx}`)}
                        onBlur={() => setFocusedTime(null)}
                        onChange={(ev) => update(row.idx, { time_return: ev.target.value })}
                      />
                      {hrReturnTime ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          HR recorded:{" "}
                          <span className="font-medium text-foreground">{hrReturnTime}</span>
                        </span>
                      ) : null}
                    </label>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </ObSection>
  );
}

/**
 * A single-line place field with the same suggestion menu as the To field. The
 * native datalist is deliberately not used: its picker arrow looked like a
 * dropdown that did nothing, and the list could not be styled to match the To
 * field's suggestions.
 */
function PlaceInput({
  value,
  options,
  disabled,
  invalid = false,
  hint,
  ariaLabel,
  placeholder,
  onChange,
}: {
  value: string;
  options: string[];
  disabled: boolean;
  invalid?: boolean | undefined;
  /** What to do about the empty cell â€” shown in red under the input. */
  hint?: string | undefined;
  ariaLabel: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const fieldId = useId();
  const listId = useId();
  const hintId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const query = typed ?? "";
  const suggestions = options
    .filter((option) => !query || option.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 6);

  // A click anywhere else closes the menu. `onBlur` covers keyboard focus
  // changes; this covers the pointer, and keeps From and To from both showing
  // their menus at once.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function choose(option: string) {
    onChange(option);
    setTyped(null);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div>
      <div ref={wrapRef} className="relative">
        <input
          id={fieldId}
          type="text"
          className={cn(FIELD_INPUT, invalid && "ring-1 ring-destructive/60")}
          disabled={disabled}
          value={value}
          role="combobox"
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          aria-describedby={hint ? hintId : undefined}
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={listId}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setTyped(null);
            setActive(-1);
          }}
          onChange={(event) => {
            onChange(event.target.value);
            setTyped(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onBlur={() => {
            setOpen(false);
            setTyped(null);
            setActive(-1);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActive((index) => Math.min(index + 1, suggestions.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => Math.max(index - 1, -1));
            } else if (event.key === "Enter" && active >= 0 && suggestions[active]) {
              event.preventDefault();
              choose(suggestions[active]);
            } else if (event.key === "Escape") {
              setOpen(false);
              setActive(-1);
            }
          }}
        />
        {open && suggestions.length > 0 ? (
          <PlaceSuggestions id={listId} options={suggestions} active={active} onChoose={choose} />
        ) : null}
      </div>
      <ObHint text={hint} id={hintId} />
    </div>
  );
}

/**
 * The Purpose(s) field with two AI helpers:
 *  - Write for me: the user types a few notes/instructions and the AI writes a
 *    short, professional purpose from them.
 *  - Improve wording: the AI rewrites whatever is already in the field, keeping
 *    the facts.
 * Both fall back to a clear toast if AI isn't configured or the request fails.
 */
function PurposeField({
  value,
  disabled,
  invalid = false,
  hint,
  onChange,
}: {
  value: string;
  disabled: boolean;
  invalid?: boolean | undefined;
  /** What to do about the empty cell â€” shown in red under the textarea. */
  hint?: string | undefined;
  onChange: (value: string) => void;
}) {
  const hintId = useId();
  const [genOpen, setGenOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<null | "generate" | "enhance">(null);

  async function runGenerate() {
    if (!notes.trim() || busy) return;
    setBusy("generate");
    try {
      const { purpose } = await writeObPurpose({
        data: { mode: "generate", context: notes, current: value },
      });
      onChange(purpose);
      setGenOpen(false);
      setNotes("");
    } catch (e) {
      toast.error(friendlyError(e, "Could not write the purpose. Please try again."));
    } finally {
      setBusy(null);
    }
  }

  async function runEnhance() {
    if (busy) return;
    if (!value.trim()) {
      toast.error("Write a rough purpose first, or use Write for me.");
      return;
    }
    setBusy("enhance");
    try {
      const { purpose } = await writeObPurpose({
        data: { mode: "enhance", context: "", current: value },
      });
      onChange(purpose);
    } catch (e) {
      toast.error(friendlyError(e, "Could not improve the wording. Please try again."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-foreground/70">
          Purpose(s)
          <Req />
        </span>
        {!disabled ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              className={`inline-flex items-center gap-1 text-xs font-medium transition-colors ${
                genOpen ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
              disabled={busy !== null}
              title="Let AI write a purpose from a few notes"
              onClick={() => setGenOpen((v) => !v)}
            >
              {busy === "generate" ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="size-3.5" aria-hidden="true" />
              )}
              Write for me
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              disabled={busy !== null}
              title="Let AI polish the current purpose"
              onClick={runEnhance}
            >
              {busy === "enhance" ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <PencilLine className="size-3.5" aria-hidden="true" />
              )}
              Improve wording
            </button>
          </div>
        ) : null}
      </div>

      {genOpen && !disabled ? (
        <div className="mb-2 rounded-xl border border-input bg-card p-3 shadow-sm motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-200">
          <div className="flex items-start gap-2.5">
            <AiMascot size="sm" className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-5 text-foreground">
                Tell the AI what happened
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                A few notes is enough. The AI will write the reason for you.
              </p>
            </div>
            <button
              type="button"
              className="-mr-1 rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
              aria-label="Close"
              onClick={() => setGenOpen(false)}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <input
            id="ob-ai-notes"
            name="ob-ai-notes"
            type="text"
            className="mt-3 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/25"
            placeholder="e.g. holiday on Oct 7 in Dipolog City, so I need to move my shift"
            value={notes}
            autoFocus
            onChange={(ev) => setNotes(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey || !ev.shiftKey)) {
                ev.preventDefault();
                void runGenerate();
              }
            }}
          />

          <div className="mt-2 flex items-center justify-end">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-sm font-medium text-foreground transition-colors hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
              disabled={busy !== null || !notes.trim()}
              onClick={runGenerate}
            >
              Write
              {busy === "generate" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      ) : null}

      <AutoTextarea
        value={value}
        disabled={disabled || busy !== null}
        invalid={invalid}
        ariaLabel="Purpose(s)"
        describedBy={hint ? hintId : undefined}
        minRows={3}
        onChange={onChange}
      />
      <ObHint text={hint} id={hintId} />
    </div>
  );
}

/**
 * A field that looks like a normal input but grows to fit multi-line text. Press
 * Enter / Shift+Enter to add a line. Height is recomputed whenever the value
 * changes so it stays in sync when a saved form is loaded. `minRows` sets the
 * comfortable starting height (e.g. the roomier Purpose field).
 */
function AutoTextarea({
  value,
  disabled,
  invalid = false,
  ariaLabel,
  describedBy,
  minRows = 1,
  onChange,
}: {
  value: string;
  disabled: boolean;
  invalid?: boolean | undefined;
  ariaLabel: string;
  /** Id of the red instruction line below, when the cell is empty. */
  describedBy?: string | undefined;
  minRows?: number;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      id={fieldId}
      rows={1}
      className={cn(
        "w-full resize-none overflow-hidden rounded-md border-0 bg-muted px-3 py-2 text-sm whitespace-pre-wrap break-words text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:text-muted-foreground",
        invalid && "ring-1 ring-destructive/60",
      )}
      style={{ minHeight: `calc(${minRows} * 1.25rem + 0.75rem)` }}
      disabled={disabled}
      value={value}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(ev) => onChange(ev.target.value)}
    />
  );
}
