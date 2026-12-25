import { useState } from "react";
import { Link } from "react-router";
import { useApi } from "../api/ApiProvider";
import { useDelinquency, useIncomeStatement, useOwnerStatement, useRentRoll } from "../api/queries";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, PageHeader, Stat, StatusBadge, saveFile } from "../components/ui";
import { date, firstOfYear, money, moneyByCurrency, today } from "../lib/format";
import { BudgetReport } from "./BudgetReport";
import { OwnerLetterPanel } from "./OwnerLetterPanel";

type Report = "rent-roll" | "delinquency" | "income-statement" | "owner-statement" | "budget";

const TITLES: Record<Report, string> = {
  "rent-roll": "Rent roll",
  delinquency: "Delinquency",
  "income-statement": "Income and expenses",
  "owner-statement": "Owner statement",
  budget: "Budget",
};

export function ReportsPage() {
  const { isStaff, canManage } = useOrg();
  const available: Report[] = isStaff
    ? ["rent-roll", "delinquency", "income-statement", "owner-statement", "budget"]
    : ["owner-statement"];
  const [report, setReport] = useState<Report>(available[0]!);

  return (
    <>
      <PageHeader title="Reports" subtitle="Reports download as CSV for a spreadsheet, or as PDF to print or send. The budget is a forecast to try out here." />
      {available.length > 1 && (
        <div className="segmented" role="tablist" aria-label="Report">
          {available.map((r) => (
            <button key={r} role="tab" aria-selected={report === r} className={report === r ? "on" : ""} onClick={() => setReport(r)}>
              {TITLES[r]}
            </button>
          ))}
        </div>
      )}
      {report === "rent-roll" && <RentRollReport />}
      {report === "delinquency" && <DelinquencyReport />}
      {report === "income-statement" && <IncomeReport />}
      {report === "owner-statement" && <OwnerReport />}
      {report === "budget" && <BudgetReport />}
      {report === "owner-statement" && canManage && <OwnerLetterPanel currency="USD" />}
    </>
  );
}

function Downloads({ path, query }: { path: string; query: Record<string, string | undefined> }) {
  const api = useApi();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const get = async (format: "csv" | "pdf") => {
    setBusy(true);
    setError(null);
    try {
      const { blob, filename } = await api.download(`/v1/reports/${path}`, { ...query, format });
      saveFile(blob, filename);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="downloads">
      <button className="button small" disabled={busy} onClick={() => void get("csv")}>
        CSV
      </button>
      <button className="button small" disabled={busy} onClick={() => void get("pdf")}>
        PDF
      </button>
      {error !== null && <ErrorBox error={error} />}
    </span>
  );
}

function DateField({ label: text, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>{text}</span>
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function RentRollReport() {
  const [asOf, setAsOf] = useState(today());
  const roll = useRentRoll(asOf);
  return (
    <section className="panel">
      <div className="toolbar">
        <DateField label="As of" value={asOf} onChange={setAsOf} />
        <Downloads path="rent-roll" query={{ asOf }} />
      </div>
      {roll.isPending && <Loading />}
      {roll.isError && <ErrorBox error={roll.error} />}
      {roll.data && (
        <>
          <div className="stats">
            <Stat label="Occupancy" value={`${roll.data.occupancyPercent}%`} />
            <Stat label="Scheduled rent" value={moneyByCurrency(roll.data.scheduledRent)} />
            <Stat label="Owed by tenants" value={moneyByCurrency(roll.data.balance)} />
          </div>
          {roll.data.rows.length === 0 ? (
            <Empty>No units.</Empty>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Unit</th>
                  <th>Status</th>
                  <th>Tenants</th>
                  <th>Lease</th>
                  <th className="num">Rent</th>
                  <th className="num">Deposit held</th>
                  <th className="num">Balance</th>
                </tr>
              </thead>
              <tbody>
                {roll.data.rows.map((r) => (
                  <tr key={r.unitId}>
                    <td>
                      <Link to={`/properties/${r.propertyId}`}>{r.address}</Link>
                    </td>
                    <td>{r.unit}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td>{r.leaseId ? <Link to={`/leases/${r.leaseId}`}>{r.tenants ?? "—"}</Link> : "—"}</td>
                    <td>{r.leaseStart ? `${date(r.leaseStart)} – ${date(r.leaseEnd)}` : "—"}</td>
                    <td className="num">{money(r.rent, r.currency)}</td>
                    <td className="num">{r.leaseId ? money(r.depositHeld, r.currency) : "—"}</td>
                    <td className="num">{r.leaseId ? money(r.balance, r.currency) : "—"}</td>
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

function DelinquencyReport() {
  const [asOf, setAsOf] = useState(today());
  const late = useDelinquency(asOf);
  return (
    <section className="panel">
      <div className="toolbar">
        <DateField label="As of" value={asOf} onChange={setAsOf} />
        <Downloads path="delinquency" query={{ asOf }} />
      </div>
      {late.isPending && <Loading />}
      {late.isError && <ErrorBox error={late.error} />}
      {late.data && late.data.rows.length === 0 && <Empty>Nobody owes anything due by {date(asOf)}.</Empty>}
      {late.data && late.data.rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Tenants</th>
              <th>Unit</th>
              <th className="num">0–30 days</th>
              <th className="num">31–60</th>
              <th className="num">61–90</th>
              <th className="num">Over 90</th>
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {late.data.rows.map((r) => (
              <tr key={r.leaseId + r.currency}>
                <td>
                  <Link to={`/leases/${r.leaseId}`}>{r.tenants ?? "—"}</Link>
                  {r.leaseStatus === "ENDED" && <span className="muted small"> former tenant</span>}
                </td>
                <td>
                  {r.address}
                  {r.unit ? `, ${r.unit}` : ""}
                </td>
                <td className="num">{money(r.days0to30, r.currency)}</td>
                <td className="num">{money(r.days31to60, r.currency)}</td>
                <td className="num">{money(r.days61to90, r.currency)}</td>
                <td className="num">{money(r.over90, r.currency)}</td>
                <td className="num owed">{money(r.total, r.currency)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={6}>Total</td>
              <td className="num">{moneyByCurrency(late.data.total)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}

function Period({
  from,
  to,
  currency,
  onChange,
}: {
  from: string;
  to: string;
  currency: string;
  onChange: (from: string, to: string, currency: string) => void;
}) {
  return (
    <>
      <DateField label="From" value={from} onChange={(v) => onChange(v, to, currency)} />
      <DateField label="To" value={to} onChange={(v) => onChange(from, v, currency)} />
      <label className="field">
        <span>Currency</span>
        <input
          value={currency}
          maxLength={3}
          size={4}
          onChange={(e) => onChange(from, to, e.target.value.toUpperCase())}
        />
      </label>
    </>
  );
}

function IncomeReport() {
  const [period, setPeriod] = useState({ from: firstOfYear(), to: today(), currency: "USD" });
  const statement = useIncomeStatement(period.from, period.to, period.currency);
  const data = statement.data;
  return (
    <section className="panel">
      <div className="toolbar">
        <Period {...period} onChange={(from, to, currency) => setPeriod({ from, to, currency })} />
        <Downloads path="income-statement" query={period} />
      </div>
      {period.from > period.to && <ErrorBox error={new Error("The period ends before it starts.")} />}
      {statement.isFetching && !data && <Loading />}
      {statement.isError && <ErrorBox error={statement.error} />}
      {data && (
        <>
          <div className="stats">
            <Stat label="Income" value={money(data.totalIncome, data.currency)} />
            <Stat label="Expenses" value={money(data.totalExpenses, data.currency)} />
            <Stat label="Net" value={money(data.net, data.currency)} />
          </div>
          <table>
            <tbody>
              <tr className="section-row">
                <td colSpan={2}>Income</td>
              </tr>
              {data.income.map((a) => (
                <tr key={a.account}>
                  <td>{a.name}</td>
                  <td className="num">{money(a.amount, data.currency)}</td>
                </tr>
              ))}
              <tr className="section-row">
                <td colSpan={2}>Expenses</td>
              </tr>
              {data.expenses.map((a) => (
                <tr key={a.account}>
                  <td>{a.name}</td>
                  <td className="num">{money(a.amount, data.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.byProperty.length > 0 && (
            <>
              <h3>By property</h3>
              <table>
                <thead>
                  <tr>
                    <th>Property</th>
                    <th className="num">Income</th>
                    <th className="num">Expenses</th>
                    <th className="num">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byProperty.map((p) => (
                    <tr key={p.propertyId}>
                      <td>
                        <Link to={`/properties/${p.propertyId}`}>{p.address}</Link>
                      </td>
                      <td className="num">{money(p.income, data.currency)}</td>
                      <td className="num">{money(p.expenses, data.currency)}</td>
                      <td className="num">{money(p.net, data.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </section>
  );
}

function OwnerReport() {
  const { canManage } = useOrg();
  const [period, setPeriod] = useState({ from: firstOfYear(), to: today(), currency: "USD" });
  const [owner, setOwner] = useState("");
  const statement = useOwnerStatement(owner.trim() || undefined, period.from, period.to, period.currency);
  const data = statement.data;
  return (
    <section className="panel">
      <div className="toolbar">
        {canManage && (
          <label className="field">
            <span>Owner</span>
            <input placeholder="Account id (empty: yours)" value={owner} onChange={(e) => setOwner(e.target.value)} />
          </label>
        )}
        <Period {...period} onChange={(from, to, currency) => setPeriod({ from, to, currency })} />
        <Downloads path="owner-statement" query={{ ...period, owner: owner.trim() || undefined }} />
      </div>
      {statement.isFetching && !data && <Loading />}
      {statement.isError && <ErrorBox error={statement.error} />}
      {data && data.properties.length === 0 && <Empty>No properties are recorded for this owner.</Empty>}
      {data && data.properties.length > 0 && (
        <>
          <div className="stats">
            <Stat label="Net, owner's share" value={money(data.net, data.currency)} />
            <Stat label="Collected" value={money(data.collected, data.currency)} hint="Includes deposits received" />
            <Stat label="Distributed" value={money(data.distributions, data.currency)} hint="Owner payouts are not built yet" />
          </div>
          <table>
            <thead>
              <tr>
                <th>Property</th>
                <th className="num">Share</th>
                <th className="num">Income</th>
                <th className="num">Expenses</th>
                <th className="num">Net</th>
                <th className="num">Collected</th>
              </tr>
            </thead>
            <tbody>
              {data.properties.map((p) => (
                <tr key={p.propertyId}>
                  <td>{p.address}</td>
                  <td className="num">{p.share}%</td>
                  <td className="num">{money(p.income, data.currency)}</td>
                  <td className="num">{money(p.expenses, data.currency)}</td>
                  <td className="num">{money(p.net, data.currency)}</td>
                  <td className="num">{money(p.collected, data.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
