import { PART_CATEGORIES, type BillPart, type HouseCategory } from "../api/house";
import { ErrorBox } from "../components/ui";
import { money } from "../lib/format";

/** A line of the form: what one utility came to on a combined bill. Lines without an amount are left out. */
export interface PartRow {
  key: number;
  category: HouseCategory;
  amount: string;
  usage: string;
  usageUnit: string;
}

let next = 0;
const row = (category: HouseCategory, usageUnit = ""): PartRow => ({ key: next++, category, amount: "", usage: "", usageUnit });

/** What most cities put on one bill. */
export const blankParts = (): PartRow[] => [row("ELECTRICITY", "kWh"), row("WATER", "gallons"), row("SEWER_TRASH")];

export const toRows = (parts: BillPart[]): PartRow[] =>
  parts.map((p) => ({
    key: next++, category: p.category, amount: String(p.amount), usage: p.usage != null ? String(p.usage) : "", usageUnit: p.usageUnit ?? "",
  }));

export const savedParts = (rows: PartRow[]): BillPart[] =>
  rows
    .filter((r) => Number(r.amount) > 0)
    .map((r) => ({
      category: r.category,
      amount: Number(r.amount),
      usage: r.usage ? Number(r.usage) : undefined,
      usageUnit: r.usage && r.usageUnit.trim() ? r.usageUnit.trim() : undefined,
    }));

/** In whole cents, so 0.1 + 0.2 is no surprise. */
export const partsTotal = (rows: PartRow[]) => rows.reduce((sum, r) => sum + Math.round((Number(r.amount) || 0) * 100), 0) / 100;

/** The assistant filling the lines in: from the bill already attached, or from one chosen here. */
export interface PartsReader {
  busy: boolean;
  /** Set when there is a bill to read. */
  onFill?: () => void;
  /** Without one: takes it, keeps it as the receipt, and reads it. */
  onFile?: (file: File) => void;
  error?: unknown;
  /** What came of it. */
  said?: string;
}

/** What to tell the person after a reading. */
export const readingSaid = (found: { parts: BillPart[]; notes: string[] }) =>
  found.parts.length === 0
    ? "The lines couldn't be read from this bill. A sharper photo or the PDF may work; or type them in."
    : `Filled in from your bill. Check each line.${found.notes.length ? ` To check: ${found.notes.join("; ")}.` : ""}`;

/** What each utility came to, so electricity and water are still followed on their own. Optional. */
export function BillParts({ rows, onChange, total, reader }: {
  rows: PartRow[];
  onChange: (rows: PartRow[]) => void;
  total: number;
  reader?: PartsReader;
}) {
  const set = (key: number, change: Partial<PartRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const sum = partsTotal(rows);
  const left = Math.round((total - sum) * 100) / 100;
  return (
    <fieldset className="stack">
      <legend>What each utility came to</legend>
      <p className="muted small">
        From the bill's own lines, so the app can tell you when your electricity or water is higher than usual. Leave a line empty if it isn't on
        your bill.
      </p>
      {reader && (
        <div className="row">
          {reader.onFill ? (
            <button type="button" className="button small primary" disabled={reader.busy} onClick={reader.onFill}>
              {reader.busy ? "Reading the lines…" : "Fill these from the bill"}
            </button>
          ) : (
            reader.onFile && (
              <label className="button small primary file-button">
                {reader.busy ? "Reading the lines…" : "Fill these from the bill (photo or PDF)"}
                <input type="file" accept="image/*,application/pdf" hidden disabled={reader.busy} aria-label="Bill for the lines"
                  onChange={(e) => e.target.files?.[0] && reader.onFile?.(e.target.files[0])} />
              </label>
            )
          )}
          {reader.said && !reader.busy && (
            <span className="small" role="status">
              {reader.said}
            </span>
          )}
        </div>
      )}
      {reader?.error != null && <ErrorBox error={reader.error} />}
      {rows.map((r, i) => (
        <div key={r.key} className="toolbar">
          <label className="field">
            <span>Utility</span>
            <select aria-label={`Utility ${i + 1}`} value={r.category} onChange={(e) => set(r.key, { category: e.target.value as HouseCategory })}>
              {PART_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Amount</span>
            <input aria-label={`Amount ${i + 1}`} type="number" min="0" step="0.01" value={r.amount} onChange={(e) => set(r.key, { amount: e.target.value })} />
          </label>
          <label className="field">
            <span>Usage, if shown</span>
            <input aria-label={`Usage ${i + 1}`} type="number" min="0" step="any" value={r.usage} onChange={(e) => set(r.key, { usage: e.target.value })} />
          </label>
          <label className="field">
            <span>Unit</span>
            <input aria-label={`Unit ${i + 1}`} maxLength={20} value={r.usageUnit} onChange={(e) => set(r.key, { usageUnit: e.target.value })} />
          </label>
          <button type="button" className="button small" onClick={() => onChange(rows.filter((x) => x.key !== r.key))}>
            Remove
          </button>
        </div>
      ))}
      <div className="row">
        <button type="button" className="button small" onClick={() => onChange([...rows, row("SEWER_TRASH")])}>
          Add a line
        </button>
        {total > 0 && sum > 0 && left > 0 && <span className="muted small">{money(left, "USD")} left: fees, taxes or an earlier balance</span>}
      </div>
      {total > 0 && left < 0 && (
        <p className="notice warn small" role="status">
          These add up to {money(sum, "USD")}, more than the bill's {money(total, "USD")}. Correct one before saving.
        </p>
      )}
    </fieldset>
  );
}
