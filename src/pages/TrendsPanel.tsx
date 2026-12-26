import { useMemo, useState } from "react";
import { useHouseInsights } from "../api/house";
import { MonthChart } from "../components/MonthChart";
import { chart, viewLabel, views, type View } from "../lib/houseTrends";

/** The house's costs month by month, against last year where there are bills, and how each utility is moving. */
export function TrendsPanel() {
  const insights = useHouseInsights().data;
  const [chosen, setChosen] = useState<View>();
  const months = useMemo(() => (Array.isArray(insights?.months) ? insights.months : []), [insights]);
  const choices = useMemo(() => views(months), [months]);
  if (!insights || !months.some((m) => Object.keys(m.byCategory).length > 0)) return null;
  const first = choices[0];
  if (!first) {
    return (
      <section className="panel stack" aria-labelledby="trends-title">
        <h2 id="trends-title">Trends</h2>
        <p className="muted small">
          One month of bills so far. Charts start with the second. Your older bills count too: most utilities' websites keep the last year or
          two as PDFs.
        </p>
      </section>
    );
  }
  const view = chosen && choices.some((c) => c.value === chosen) ? chosen : first.value;
  return (
    <section className="panel stack" aria-labelledby="trends-title">
      <h2 id="trends-title">Trends</h2>
      <div className="filters">
        <label>
          Show{" "}
          <select value={view} onChange={(e) => setChosen(e.target.value as View)}>
            {choices.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <span className="muted small">By the month on the bill</span>
      </div>
      <MonthChart data={chart(months, view)} currency={insights.currency} title={`${viewLabel(view)}, the last twelve months`} />
      {insights.trends.length > 0 && (
        <ul className="small">
          {insights.trends.map((t) => (
            <li key={t.kind}>{t.summary}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
