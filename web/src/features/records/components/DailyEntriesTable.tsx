import { formatDayInPeriod, isSunday, dateOfDay } from "@swiftslip/shared/period";
import type { DtrEntry, DtrHeader, DtrTemplate } from "@swiftslip/shared/types";

export function DailyEntriesTable({
  template,
  header,
  days,
  entryFor,
  onCellChange,
  onClear,
  canEdit,
  busy,
}: {
  template: DtrTemplate;
  header: DtrHeader;
  days: number[];
  entryFor: (day: number) => DtrEntry;
  onCellChange: (day: number, patch: Partial<DtrEntry>) => void;
  onClear: () => void;
  canEdit: boolean;
  busy: boolean;
}) {
  const cellFields = ["time_in", "time_out", "schedule", "remarks"] as const;
  const cellLabels = {
    time_in: template.columns.in,
    time_out: template.columns.out,
    schedule: template.columns.schedule,
    remarks: template.columns.remarks,
  };

  return (
    <section className="form-fill shrink-0 rounded-xl border bg-card p-3 shadow-sm">
      {/* Natural height, like LOA's field cards: the column scrolls (see
          RecordEditor) rather than this card being squeezed. `flex-1` used to
          live here, with the attachments card added it was the only flexible
          child, so it shrank to make room instead of keeping its proportion. */}
      <div className="mb-2 flex shrink-0 items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Daily entries</h2>
        {canEdit ? (
          <button type="button" className="btn btn-outline" disabled={busy} onClick={onClear}>
            Clear
          </button>
        ) : null}
      </div>
      {/* No `overflow` of its own: it must NOT become a scroll container, or
          the sticky header below would stick to this div (which never scrolls)
          instead of the column scrolling past it. */}
      <div>
        <table className="w-full table-fixed border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-card">
            <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="w-20 py-1.5">Date</th>
              <th className="py-1.5">{template.columns.in}</th>
              <th className="py-1.5">{template.columns.out}</th>
              <th className="py-1.5">{template.columns.schedule}</th>
              <th className="py-1.5">{template.columns.remarks}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const entry = entryFor(day);
              // A Sunday with a blank REMARKS cell prints as the rest-day note. It
              // is a placeholder only: nothing is written into the record, so a
              // typed remark is never overwritten.
              const date = dateOfDay(day, header.period, header.month, header.year);
              const sunday = isSunday(date.day, date.month, date.year);
              const restDay = sunday && !entry.remarks.trim();
              return (
                <tr key={day} className="border-t">
                  <td className="py-0.5 pr-2 text-xs text-muted-foreground">
                    {formatDayInPeriod(day, header.period, header.month, header.year)}
                    {sunday ? (
                      <span className="ml-1 text-[10px] uppercase tracking-wide opacity-70">
                        Sun
                      </span>
                    ) : null}
                  </td>
                  {cellFields.map((field, i) => (
                    <td
                      key={field}
                      className={i === cellFields.length - 1 ? "py-0.5" : "py-0.5 pr-1.5"}
                    >
                      <input
                        id={`dtr-entry-${day}-${field}`}
                        name={`entry_${day}_${field}`}
                        className="inp"
                        disabled={!canEdit}
                        value={entry[field]}
                        aria-label={`${cellLabels[field]} for ${formatDayInPeriod(day, header.period, header.month, header.year)}`}
                        placeholder={field === "remarks" && restDay ? "SUNDAY" : undefined}
                        onChange={(ev) => onCellChange(day, { [field]: ev.target.value })}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
