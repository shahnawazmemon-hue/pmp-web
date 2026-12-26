import { useState } from "react";
import { money } from "../lib/format";
import { monthName, ticks, type ChartData, type Series } from "../lib/houseTrends";

/**
 * Twelve months of columns, stacked or side by side. Plain HTML, so its text stays readable at any width. Each month can be
 * pointed at or tabbed to for its figures, and the same figures are in a table below.
 */
export function MonthChart({ data, currency, title }: { data: ChartData; currency: string; title: string }) {
  const [at, setAt] = useState<number>();
  const { months, series, stacked } = data;
  const totals = months.map((_, i) => series.reduce((sum, s) => sum + amount(s, i), 0));
  const top = Math.max(...(stacked ? totals : series.flatMap((s) => s.values)));
  const steps = ticks(top);
  const max = steps[steps.length - 1] ?? 1;
  const share = (v: number) => `${(v / max) * 100}%`;
  const whole = (v: number) => money(v, currency).replace(/\.00$/, "");
  const said = (i: number) => {
    const parts = series.filter((s) => amount(s, i) > 0).map((s) => `${s.label} ${money(amount(s, i), currency)}`);
    const sum = stacked && parts.length > 1 ? `, total ${money(totals[i], currency)}` : "";
    return `${monthName(months[i] ?? "", true)}: ${parts.join(", ") || "nothing"}${sum}`;
  };

  return (
    <figure className="chart">
      {series.length > 1 && (
        <figcaption className="chart-legend">
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} /> {s.label}
            </span>
          ))}
        </figcaption>
      )}
      <div className="chart-plot" role="group" aria-label={title} onPointerLeave={() => setAt(undefined)}>
        {steps.map((v) => (
          <div key={v} className="chart-line" style={{ bottom: share(v) }}>
            <span>{whole(v)}</span>
          </div>
        ))}
        <div className="chart-months">
          {months.map((m, i) => (
            <div
              key={m}
              className={`chart-month${at === i ? " on" : ""}`}
              role="img"
              tabIndex={0}
              aria-label={said(i)}
              onPointerEnter={() => setAt(i)}
              onPointerDown={() => setAt(i)}
              onFocus={() => setAt(i)}
              onBlur={() => setAt(undefined)}
              onKeyDown={(e) => e.key === "Escape" && setAt(undefined)}
            >
              <div className={stacked ? "chart-stack" : "chart-side"}>
                {series.map((s) => amount(s, i) > 0 && <b key={s.key} style={{ height: share(amount(s, i)), background: s.color }} />)}
              </div>
              <span className="chart-name">
                {monthName(m)}
                {(i === 0 || m.endsWith("-01")) && <small>{m.slice(0, 4)}</small>}
              </span>
            </div>
          ))}
        </div>
        {at !== undefined && (
          <div className="chart-tip" aria-hidden="true" style={at < months.length / 2 ? { left: across(at + 1, months.length) } : { right: across(months.length - at, months.length) }}>
            <span className="muted">{monthName(months[at] ?? "", true)}</span>
            {[...series].reverse().map(
              (s) =>
                amount(s, at) > 0 && (
                  <span key={s.key}>
                    <i style={{ background: s.color }} /> <strong>{money(amount(s, at), currency)}</strong> <span className="muted">{s.label}</span>
                  </span>
                ),
            )}
            {(totals[at] ?? 0) === 0 && <span>No bills</span>}
            {stacked && series.filter((s) => amount(s, at) > 0).length > 1 && (
              <span>
                <strong>{money((totals[at] ?? 0), currency)}</strong> <span className="muted">in all</span>
              </span>
            )}
          </div>
        )}
      </div>
      <details className="small">
        <summary>See the figures</summary>
        <div className="chart-table">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                {series.map((s) => (
                  <th key={s.key} className="num">
                    {s.label}
                  </th>
                ))}
                {stacked && series.length > 1 && <th className="num">Total</th>}
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => (
                <tr key={m}>
                  <td>{monthName(m, true)}</td>
                  {series.map((s) => (
                    <td key={s.key} className="num">
                      {amount(s, i) > 0 ? money(amount(s, i), currency) : "—"}
                    </td>
                  ))}
                  {stacked && series.length > 1 && <td className="num">{(totals[i] ?? 0) > 0 ? money(totals[i], currency) : "—"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

const amount = (s: Series, month: number) => s.values[month] ?? 0;
const across = (i: number, of: number) => `${(i / of) * 100}%`;
