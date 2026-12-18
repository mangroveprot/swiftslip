import { useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";

import type { OtEntry } from "@swiftslip/shared/types";

const EMPTY_ENTRY: Omit<OtEntry, "idx"> = {
  date_of_ot: "",
  regular_from: "",
  regular_to: "",
  actual_from: "",
  actual_to: "",
  total_hours: "",
  validation: "",
};

/**
 * The OT table, one row per date, the twin of the OB itinerary and the COS
 * schedule block. The template repeats its value row, so the entries are a list.
 */
export function OtEntriesTable({
  entries,
  setEntries,
  canEdit,
  busy,
}: {
  entries: OtEntry[];
  setEntries: (entries: OtEntry[]) => void;
  canEdit: boolean;
  busy: boolean;
}) {
  // An editable form always shows at least one OT row, like the paper sheet.
  // Saved forms can have an empty list (no rows in the database), so seed a
  // blank one whenever the list is empty instead of making the employee click
  // Add date before they can type anything. Read-only views keep the empty state.
  const displayEntries = canEdit && entries.length === 0 ? [{ idx: 0, ...EMPTY_ENTRY }] : entries;
  useEffect(() => {
    if (canEdit && entries.length === 0) setEntries([{ idx: 0, ...EMPTY_ENTRY }]);
  }, [canEdit, entries.length, setEntries]);

  const reindex = (next: Omit<OtEntry, "idx">[]): OtEntry[] =>
    next.map((e, idx) => ({ idx, ...e }));

  const update = (idx: number, patch: Partial<OtEntry>) =>
    setEntries(displayEntries.map((e) => (e.idx === idx ? { ...e, ...patch } : e)));

  return (
    <section className="flex shrink-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight">Overtime</h2>
        {canEdit ? (
          <button
            type="button"
            className="btn btn-outline"
            disabled={busy}
            onClick={() =>
              setEntries([...displayEntries, { idx: displayEntries.length, ...EMPTY_ENTRY }])
            }
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Add date</span>
          </button>
        ) : null}
      </div>

      <div className={displayEntries.length > 1 ? "mt-4 min-h-0 space-y-6" : "mt-4 min-h-0"}>
        {displayEntries.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-background/50 px-4 py-8 text-center text-sm text-muted-foreground">
            No dates yet. Click “Add date” to add the first OT line.
          </div>
        ) : (
          displayEntries.map((entry, i) => (
            <div
              key={entry.idx}
              className={
                i > 0
                  ? "border-t pt-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300"
                  : "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300"
              }
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                    {i + 1}
                  </span>
                  OT {i + 1}
                </span>
                {canEdit ? (
                  <button
                    type="button"
                    className="btn btn-outline size-7 p-0 text-destructive"
                    disabled={busy}
                    aria-label={`Remove OT line ${i + 1}`}
                    title="Remove line"
                    onClick={() =>
                      setEntries(reindex(displayEntries.filter((e) => e.idx !== entry.idx)))
                    }
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <label className="block">
                  <span className="lbl">Date of OT Work</span>
                  <input
                    id={`ot-date-${entry.idx}`}
                    name={`ot_date_${entry.idx}`}
                    type="date"
                    className="inp"
                    disabled={!canEdit}
                    value={entry.date_of_ot}
                    aria-label={`Date of OT work ${i + 1}`}
                    onChange={(ev) => update(entry.idx, { date_of_ot: ev.target.value })}
                  />
                </label>

                <TimePair
                  label="Regular Shift Schedule"
                  index={i}
                  prefix="regular"
                  from={entry.regular_from}
                  to={entry.regular_to}
                  disabled={!canEdit}
                  onChange={(patch) => update(entry.idx, patch)}
                />
                <TimePair
                  label="Actual OT Hours"
                  index={i}
                  prefix="actual"
                  from={entry.actual_from}
                  to={entry.actual_to}
                  disabled={!canEdit}
                  onChange={(patch) => update(entry.idx, patch)}
                />

                <label className="block">
                  <span className="lbl">Total OT Hours</span>
                  <input
                    id={`ot-total-${entry.idx}`}
                    name={`ot_total_${entry.idx}`}
                    type="text"
                    className="inp"
                    disabled={!canEdit}
                    placeholder="e.g. 3"
                    value={entry.total_hours}
                    aria-label={`Total OT hours ${i + 1}`}
                    onChange={(ev) => update(entry.idx, { total_hours: ev.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="lbl">OT Validation</span>
                  <input
                    id={`ot-validation-${entry.idx}`}
                    name={`ot_validation_${entry.idx}`}
                    type="text"
                    className="inp"
                    disabled={!canEdit}
                    placeholder="For HR use only"
                    value={entry.validation}
                    aria-label={`OT validation ${i + 1}`}
                    onChange={(ev) => update(entry.idx, { validation: ev.target.value })}
                  />
                </label>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

/** A FROM / TO pair of time pickers for one side of the row. */
function TimePair({
  label,
  index,
  prefix,
  from,
  to,
  disabled,
  onChange,
}: {
  label: string;
  index: number;
  /** Which side this is, the stored column names are prefixed. */
  prefix: "regular" | "actual";
  from: string;
  to: string;
  disabled: boolean;
  onChange: (patch: Partial<OtEntry>) => void;
}) {
  const set = (part: "from" | "to") => (value: string) =>
    onChange({ [`${prefix}_${part}`]: value } as Partial<OtEntry>);

  return (
    <div>
      <span className="lbl">{label}</span>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-[10px] text-muted-foreground">From</span>
          <input
            id={`ot-${prefix}-from-${index}`}
            name={`ot_${prefix}_from_${index}`}
            type="time"
            className="inp"
            disabled={disabled}
            value={from}
            aria-label={`${label} from ${index + 1}`}
            onChange={(ev) => set("from")(ev.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-[10px] text-muted-foreground">To</span>
          <input
            id={`ot-${prefix}-to-${index}`}
            name={`ot_${prefix}_to_${index}`}
            type="time"
            className="inp"
            disabled={disabled}
            value={to}
            aria-label={`${label} to ${index + 1}`}
            onChange={(ev) => set("to")(ev.target.value)}
          />
        </label>
      </div>
    </div>
  );
}
