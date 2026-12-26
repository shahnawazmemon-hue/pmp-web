import { CATEGORIES, categoryLabel, type HouseCategory, type HouseMonth } from "../api/house";

export interface Series {
  key: string;
  label: string;
  /** A colour from the stylesheet; it belongs to the series, whatever else is shown */
  color: string;
  values: number[];
}

/** What a chart shows: twelve months, and one or more series. `stacked`: parts of one total; otherwise side by side. */
export interface ChartData {
  months: string[];
  series: Series[];
  stacked: boolean;
}

const UTILITIES = CATEGORIES.filter((c) => c.utility).map((c) => c.value);
const GROUPS: { key: string; label: string; color: string; of: HouseCategory[] }[] = [
  { key: "utilities", label: "Utilities", color: "var(--chart-1)", of: UTILITIES },
  { key: "payments", label: "Mortgage, insurance, tax, HOA", color: "var(--chart-2)", of: ["MORTGAGE", "INSURANCE", "PROPERTY_TAX", "HOA"] },
  { key: "work", label: "Repairs and improvements", color: "var(--chart-3)", of: ["REPAIR", "IMPROVEMENT"] },
  { key: "other", label: "Other", color: "var(--chart-4)", of: ["OTHER"] },
];

export type View = "UTILITIES" | "EVERYTHING" | HouseCategory;

const total = (m: HouseMonth | undefined, of: HouseCategory[]) => of.reduce((sum, c) => sum + (m?.byCategory[c] ?? 0), 0);

/** The months given (24, oldest first) with anything of these kinds in them. */
const used = (months: HouseMonth[], of: HouseCategory[]) => months.filter((m) => total(m, of) > 0).length;

/** What there is enough of to chart: two months or more. All utilities first, as the mortgage dwarfs them in everything. */
export function views(months: HouseMonth[]): { value: View; label: string }[] {
  const each = CATEGORIES.filter((c) => c.value !== "UTILITIES" && used(months, [c.value]) >= 2);
  const everything = used(months, CATEGORIES.map((c) => c.value)) >= 2;
  return [
    ...(used(months, UTILITIES) >= 2 ? [{ value: "UTILITIES" as const, label: "All utilities" }] : []),
    ...(everything ? [{ value: "EVERYTHING" as const, label: "Everything" }] : []),
    ...each.map((c) => ({ value: c.value, label: c.label })),
  ];
}

/** Everything is split into groups; one kind (or the utilities) is set against the same months a year before, when there are any. */
export function chart(months: HouseMonth[], view: View): ChartData {
  const now = months.slice(-12);
  const names = now.map((m) => m.month);
  if (view === "EVERYTHING") {
    const series = GROUPS.map((g) => ({ key: g.key, label: g.label, color: g.color, values: now.map((m) => total(m, g.of)) }));
    return { months: names, stacked: true, series: series.filter((s) => s.values.some((v) => v > 0)) };
  }
  const of = view === "UTILITIES" ? UTILITIES : [view];
  const before = now.map((_, i) => total(months[months.length - 24 + i], of));
  const current: Series = { key: "now", label: "Last 12 months", color: "var(--chart-1)", values: now.map((m) => total(m, of)) };
  const earlier: Series = { key: "before", label: "A year earlier", color: "var(--chart-quiet)", values: before };
  return { months: names, stacked: false, series: before.some((v) => v > 0) ? [earlier, current] : [current] };
}

export const viewLabel = (v: View) => (v === "UTILITIES" ? "All utilities" : v === "EVERYTHING" ? "Everything" : categoryLabel(v));

/** Clean steps from zero to at least `max`: 0, 50, 100, 150. */
export function ticks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((n) => n * power).find((s) => s >= rough) ?? 10 * power);
  const out = [0];
  while ((out[out.length - 1] ?? max) < max) out.push(out.length * step);
  return out;
}

/** "2026-12" -> "Dec" or "December 2026". */
export function monthName(month: string, long = false): string {
  const [y = 0, m = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", long ? { month: "long", year: "numeric", timeZone: "UTC" } : { month: "short", timeZone: "UTC" });
}
