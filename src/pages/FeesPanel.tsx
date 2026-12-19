import { useState } from "react";
import { useMarketplaceFees } from "../api/marketplace";
import { ErrorBox, Loading } from "../components/ui";
import { money } from "../lib/format";

type Period = "month" | "lastMonth" | "year";

const PERIODS: { key: Period; text: string }[] = [
  { key: "month", text: "This month" },
  { key: "lastMonth", text: "Last month" },
  { key: "year", text: "This year" },
];

/** The days a period covers: from inclusive, to exclusive, in UTC as the API counts them. */
export function periodDays(period: Period, now: Date = new Date()): { from: string; to: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const utc = (year: number, month: number) => new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  switch (period) {
    case "month":
      return { from: utc(y, m), to: utc(y, m + 1) };
    case "lastMonth":
      return { from: utc(y, m - 1), to: utc(y, m) };
    case "year":
      return { from: utc(y, 0), to: utc(y + 1, 0) };
  }
}

/** What the platform kept from marketplace payouts: the fee on each paid provider invoice. */
export function FeesPanel() {
  const [period, setPeriod] = useState<Period>("month");
  const { from, to } = periodDays(period);
  const fees = useMarketplaceFees(from, to, true);

  return (
    <section id="fees" className="panel stack" aria-labelledby="fees-title">
      <div className="row">
        <h3 id="fees-title">Platform fees</h3>
        <div className="segmented" role="tablist" aria-label="Period">
          {PERIODS.map((p) => (
            <button key={p.key} role="tab" aria-selected={period === p.key} className={period === p.key ? "on" : ""}
              onClick={() => setPeriod(p.key)}>
              {p.text}
            </button>
          ))}
        </div>
      </div>
      {fees.isPending && <Loading what="fees" />}
      {fees.isError && <ErrorBox error={fees.error} />}
      {fees.data && fees.data.length === 0 && <p className="muted">No provider was paid in this period.</p>}
      {fees.data && fees.data.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Currency</th>
              <th>Payouts</th>
              <th>Invoices paid</th>
              <th>Fees kept</th>
            </tr>
          </thead>
          <tbody>
            {fees.data.map((f) => (
              <tr key={f.currency}>
                <td>{f.currency}</td>
                <td>{f.payouts}</td>
                <td>{money(f.paid, f.currency)}</td>
                <td><strong>{money(f.fees, f.currency)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted small">Counted when the payout is paid. Days are UTC.</p>
    </section>
  );
}
