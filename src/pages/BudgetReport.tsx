import { useDeferredValue, useState } from "react";
import { Link } from "react-router";
import { useBudget, useExplainBudget, type BudgetAsk } from "../api/batch7";
import { ErrorBox, Loading, Stat } from "../components/ui";
import { money } from "../lib/format";

const LIMITS = { rentChange: [-50, 50], vacancy: [0, 100], expenseChange: [-90, 200] } as const;
type Percent = keyof typeof LIMITS;

/** Next year worked out from the leases, repairs and equipment on record; each percentage is a what-if. */
export function BudgetReport() {
  const next = new Date().getFullYear() + 1;
  const [year, setYear] = useState(next);
  const [typed, setTyped] = useState<Record<Percent, string>>({ rentChange: "0", vacancy: "5", expenseChange: "3" });
  const wrong = (Object.keys(LIMITS) as Percent[]).find((k) => typed[k].trim() === "" || !(Number(typed[k]) >= LIMITS[k][0] && Number(typed[k]) <= LIMITS[k][1]));
  const ask: BudgetAsk = {
    year,
    rentChange: wrong ? 0 : Number(typed.rentChange),
    vacancy: wrong ? 5 : Number(typed.vacancy),
    expenseChange: wrong ? 3 : Number(typed.expenseChange),
    currency: "USD",
  };
  const budget = useBudget(ask);
  const explain = useExplainBudget();
  const b = useDeferredValue(budget.data);
  const change = () => explain.reset();

  const field = (key: Percent, text: string) => (
    <label className="field">
      <span>{text}</span>
      <input
        type="number"
        step="0.5"
        min={LIMITS[key][0]}
        max={LIMITS[key][1]}
        value={typed[key]}
        onChange={(e) => {
          setTyped((t) => ({ ...t, [key]: e.target.value }));
          change();
        }}
      />
    </label>
  );
  return (
    <section className="panel">
      <div className="toolbar">
        <label className="field">
          <span>Year</span>
          <select
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value));
              change();
            }}
          >
            {[next - 1, next, next + 1].map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        {field("rentChange", "Rent change at renewal, %")}
        {field("vacancy", "Empty or unpaid, %")}
        {field("expenseChange", "Repair costs change, %")}
        <button className="button small" disabled={explain.isPending || !!wrong} onClick={() => explain.mutate(ask)}>
          {explain.isPending ? "Explaining…" : "Explain it"}
        </button>
      </div>
      {wrong && (
        <p className="notice warn">
          Give a percentage from {LIMITS[wrong][0]} to {LIMITS[wrong][1]}.
        </p>
      )}
      {budget.isPending && <Loading what="the budget" />}
      {budget.isError && <ErrorBox error={budget.error} />}
      {explain.isError && <ErrorBox error={explain.error} />}
      {b && !wrong && (
        <>
          <div className="stats">
            <Stat label="Income" value={money(b.income, b.currency)} hint={`${money(b.lastYearIncome, b.currency)} in the last 12 months`} />
            <Stat label="Repairs" value={money(b.repairs, b.currency)} />
            <Stat label="Replacements" value={money(b.replacements, b.currency)} />
            <Stat label="Left over" value={money(b.net, b.currency)} hint="Before mortgage, taxes and insurance" />
          </div>
          {explain.data?.explanation && explain.data.model && <p className="notice info">{explain.data.explanation}</p>}
          <h3>What it's made of</h3>
          <ul>
            {b.drivers.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          {b.noCost.length > 0 && <p className="muted small">Due, with no cost on record: {b.noCost.join("; ")}. Add a cost to its equipment to count it.</p>}
          {b.byProperty.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Property</th>
                  <th className="num">Rent</th>
                  <th className="num">Repairs</th>
                  <th className="num">Replacements</th>
                  <th className="num">Left over</th>
                </tr>
              </thead>
              <tbody>
                {b.byProperty.map((p) => (
                  <tr key={p.propertyId}>
                    <td>
                      <Link to={`/properties/${p.propertyId}`}>{p.address}</Link>
                    </td>
                    <td className="num">{money(p.rent, b.currency)}</td>
                    <td className="num">{money(p.repairs, b.currency)}</td>
                    <td className="num">{money(p.replacements, b.currency)}</td>
                    <td className={p.net < 0 ? "num owed" : "num"}>{money(p.net, b.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
