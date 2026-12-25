import { useEnergy } from "../api/batch7";
import { money } from "../lib/format";

/** Where the house could save on energy: published rules of thumb on its own bills, with their source. */
export function EnergyPanel() {
  const energy = useEnergy().data;
  if (!energy || !Array.isArray(energy.ideas) || (energy.ideas.length === 0 && energy.needs.length === 0)) return null;
  const spent = [
    energy.electricity != null && `${money(energy.electricity, energy.currency)} on electricity`,
    energy.gas != null && `${money(energy.gas, energy.currency)} on gas`,
  ].filter(Boolean);
  return (
    <section className="panel stack" aria-labelledby="energy-title">
      <h2 id="energy-title">Save on energy</h2>
      {spent.length > 0 && <p className="muted small">In the last twelve months: {spent.join(" and ")}.</p>}
      {energy.ideas.map((i) => (
        <div key={i.title} className="stack">
          <strong>
            {i.title}
            {i.low != null && i.high != null && (
              <span className="badge good">
                {i.low === i.high ? `About ${money(i.low, energy.currency)}` : `${money(i.low, energy.currency)} to ${money(i.high, energy.currency)}`} a year
              </span>
            )}
          </strong>
          <span className="small">
            {i.detail}{" "}
            {i.sourceUrl?.startsWith("https://") && (
              <a href={i.sourceUrl} target="_blank" rel="noreferrer">
                {i.source}
              </a>
            )}
          </span>
        </div>
      ))}
      {energy.needs.length > 0 && (
        <ul className="muted small">
          {energy.needs.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
