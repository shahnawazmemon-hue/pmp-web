import { useHouseUsage } from "../api/batch4";
import { categoryLabel } from "../api/house";
import { date } from "../lib/format";

/** Utility bills well above the usual, with what to check: often a leak. Nothing shows when all is normal. */
export function UsagePanel() {
  const usage = useHouseUsage();
  const spikes = (usage.data ?? []).flatMap((u) => u.spikes).filter((s) => s.billDate >= new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10));
  if (spikes.length === 0) return null;
  return (
    <section className="panel stack notice warn" aria-labelledby="usage-title">
      <h2 id="usage-title">Higher than usual</h2>
      {spikes.map((s) => (
        <div key={`${s.costId}-${s.category}`} className="stack">
          <strong>
            {categoryLabel(s.category)}, bill of {date(s.billDate)}: up {s.percentAbove}%
          </strong>
          <span className="small">{s.summary}</span>
          <ul className="small">
            {s.whatToCheck.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
