import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useRentRoll } from "../api/queries";
import type { RentRollRow, UnitStatus } from "../api/types";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/ui";
import { date, money } from "../lib/format";
import { useOrg } from "../org/OrgProvider";

const FILTERS: Array<{ value: UnitStatus | "ALL"; text: string }> = [
  { value: "ALL", text: "All units" },
  { value: "OCCUPIED", text: "Occupied" },
  { value: "NOTICE", text: "On notice" },
  { value: "VACANT", text: "Vacant" },
  { value: "OFFLINE", text: "Offline" },
];

/** Every unit in the organization, grouped by property: the rent roll as of today. */
export function PortfolioPage() {
  const roll = useRentRoll();
  const [status, setStatus] = useState<UnitStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const { canManage } = useOrg();

  const groups = useMemo(() => {
    const words = search.trim().toLowerCase();
    const rows = (roll.data?.rows ?? []).filter(
      (r) =>
        (status === "ALL" || r.status === status) &&
        (!words || `${r.address} ${r.unit} ${r.tenants ?? ""}`.toLowerCase().includes(words)),
    );
    const byProperty = new Map<string, RentRollRow[]>();
    for (const row of rows) byProperty.set(row.propertyId, [...(byProperty.get(row.propertyId) ?? []), row]);
    return [...byProperty.entries()];
  }, [roll.data, status, search]);

  return (
    <>
      <PageHeader
        title="Portfolio"
        subtitle={
          roll.data &&
          `${roll.data.units} units · ${roll.data.occupied} occupied · ${roll.data.onNotice} on notice · ${roll.data.vacant} vacant · ${roll.data.offline} offline`
        }
        actions={
          canManage && (
            <Link className="button primary" to="/properties/new">
              Add property
            </Link>
          )
        }
      />
      <div className="toolbar">
        <input
          type="search"
          placeholder="Address, unit or tenant"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search"
        />
        <div className="segmented" role="group" aria-label="Unit status">
          {FILTERS.map((f) => (
            <button key={f.value} className={status === f.value ? "on" : ""} onClick={() => setStatus(f.value)}>
              {f.text}
            </button>
          ))}
        </div>
      </div>

      {roll.isPending && <Loading what="the portfolio" />}
      {roll.isError && <ErrorBox error={roll.error} onRetry={() => void roll.refetch()} />}
      {roll.data && groups.length === 0 && <Empty>No units match.</Empty>}

      {groups.map(([propertyId, rows]) => (
        <section className="panel" key={propertyId}>
          <h2>
            <Link to={`/properties/${propertyId}`}>{rows[0]?.address}</Link>
          </h2>
          <table>
            <thead>
              <tr>
                <th>Unit</th>
                <th>Status</th>
                <th>Tenants</th>
                <th>Lease ends</th>
                <th className="num">Rent</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.unitId}>
                  <td>{r.unit}</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <td>{r.leaseId ? <Link to={`/leases/${r.leaseId}`}>{r.tenants ?? "Lease"}</Link> : "—"}</td>
                  <td>{r.moveOut ? `Moving out ${date(r.moveOut)}` : date(r.leaseEnd)}</td>
                  <td className="num">{r.rent !== null ? money(r.rent, r.currency) : money(r.marketRent, r.currency)}</td>
                  <td className={`num ${r.balance && r.balance > 0 ? "owed" : ""}`}>
                    {r.leaseId ? money(r.balance, r.currency) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}
