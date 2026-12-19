import { Link } from "react-router";
import { useBills, useDelinquency, useIncomeStatement, useRentRoll } from "../api/queries";
import { ErrorBox, Loading, Stat, StatusBadge, Empty } from "../components/ui";
import { date, firstOfMonth, money, moneyByCurrency, today } from "../lib/format";
import { AskPortfolio } from "./AskPortfolio";
import { WarningsPanel } from "./WarningsPanel";

/** The organization at a glance, for staff: the first section of their home page. */
export function StaffDashboard() {
  const roll = useRentRoll();
  const late = useDelinquency();
  const bills = useBills("PENDING_APPROVAL");
  const month = useIncomeStatement(firstOfMonth(), today(), "USD");

  return (
    <>
      <AskPortfolio />
      <div id="warnings">
        <WarningsPanel />
      </div>
      <section className="stats">
        <Stat
          label="Occupancy"
          value={roll.data ? `${roll.data.occupancyPercent}%` : "…"}
          hint={roll.data && `${roll.data.occupied + roll.data.onNotice} of ${roll.data.units - roll.data.offline} lettable units`}
        />
        <Stat
          label="Owed by tenants"
          value={late.data ? moneyByCurrency(late.data.total) : "…"}
          hint={late.data && `${late.data.rows.length} lease${late.data.rows.length === 1 ? "" : "s"} behind`}
        />
        <Stat
          label="Bills to approve"
          value={bills.data ? bills.data.length : "…"}
          hint={bills.data && money(bills.data.reduce((sum, b) => sum + b.amount.amount, 0), "USD")}
        />
        <Stat
          label="Net this month"
          value={month.data ? money(month.data.net, month.data.currency) : "…"}
          hint={month.data && `${money(month.data.totalIncome, "USD")} in, ${money(month.data.totalExpenses, "USD")} out`}
        />
      </section>
      {(roll.isError || late.isError || bills.isError || month.isError) && (
        <ErrorBox error={roll.error ?? late.error ?? bills.error ?? month.error} />
      )}

      <div className="two-columns">
        <section className="panel">
          <h2>Most behind</h2>
          {late.isPending ? (
            <Loading />
          ) : late.data && late.data.rows.length > 0 ? (
            <table>
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Unit</th>
                  <th className="num">Owed</th>
                  <th>Since</th>
                </tr>
              </thead>
              <tbody>
                {late.data.rows.slice(0, 6).map((r) => (
                  <tr key={r.leaseId + r.currency}>
                    <td>
                      <Link to={`/leases/${r.leaseId}`}>{r.tenants ?? "—"}</Link>
                    </td>
                    <td>
                      {r.address}
                      {r.unit ? `, ${r.unit}` : ""}
                    </td>
                    <td className="num">{money(r.total, r.currency)}</td>
                    <td>{date(r.oldestDue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Nobody is behind on rent.</Empty>
          )}
        </section>

        <section className="panel">
          <h2>
            Bills awaiting approval <Link to="/bills" className="small-link">All bills</Link>
          </h2>
          {bills.isPending ? (
            <Loading />
          ) : bills.data && bills.data.length > 0 ? (
            <table>
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th className="num">Amount</th>
                  <th>Due</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {bills.data.slice(0, 6).map((b) => (
                  <tr key={b.id}>
                    <td>{b.vendorName ?? "—"}</td>
                    <td className="num">{money(b.amount.amount, b.amount.currency)}</td>
                    <td>{date(b.dueDate)}</td>
                    <td>
                      <StatusBadge status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No bills waiting.</Empty>
          )}
        </section>
      </div>
    </>
  );
}
