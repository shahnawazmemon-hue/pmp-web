import { useHouseInsights } from "../api/house";
import { money } from "../lib/format";

/** Where the house could save: published rules of thumb on its own bills with their source, and prices that crept up. */
export function SavingsPanel() {
  const insights = useHouseInsights().data;
  const savings = insights?.savings;
  if (!insights || !savings || (savings.ideas.length === 0 && savings.needs.length === 0)) return null;
  const { currency } = insights;
  const whole = (v: number) => money(v, currency).replace(/\.00$/, "");
  const range = (low: number, high: number) => (low === high ? `About ${whole(high)}` : low === 0 ? `Up to ${whole(high)}` : `${whole(low)} to ${whole(high)}`);
  const priced = savings.ideas.filter((i) => i.high != null).length;
  return (
    <section className="panel stack" aria-labelledby="savings-title">
      <h2 id="savings-title">Ways to save</h2>
      {priced > 1 && savings.low != null && savings.high != null && (
        <div>
          <strong>{range(savings.low, savings.high)} a year</strong> <span className="muted">if every idea with a figure fits your house. These are estimates.</span>
        </div>
      )}
      {savings.ideas.map((i) => (
        <div key={i.title} className="stack">
          <strong>
            {i.title} {i.low != null && i.high != null && <span className="badge good">{range(i.low, i.high)} a year</span>}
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
      {savings.needs.length > 0 && (
        <ul className="muted small">
          {savings.needs.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
