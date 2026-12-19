import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useLeases, usePropertyNames } from "../api/queries";
import type { LeaseStatus } from "../api/types";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/ui";
import { date, money } from "../lib/format";
import { useOrg } from "../org/OrgProvider";

const TABS: Array<{ status: LeaseStatus | undefined; text: string }> = [
  { status: "ACTIVE", text: "Active" },
  { status: "DRAFT", text: "Drafts" },
  { status: "ENDED", text: "Ended" },
  { status: undefined, text: "All" },
];

export function LeasesPage() {
  const [params] = useSearchParams();
  const asked = params.get("status");
  const [status, setStatus] = useState<LeaseStatus | undefined>(() =>
    asked === "ALL" ? undefined : (TABS.find((t) => t.status === asked)?.status ?? "ACTIVE"));
  const leases = useLeases(status);
  const places = usePropertyNames();
  const { canManage } = useOrg();

  return (
    <>
      <PageHeader
        title="Leases"
        subtitle="Newest start first."
        actions={
          canManage && (
            <Link className="button primary" to="/leases/new">
              New lease
            </Link>
          )
        }
      />
      <div className="segmented" role="tablist" aria-label="Lease status">
        {TABS.map((t) => (
          <button key={t.text} role="tab" aria-selected={status === t.status} className={status === t.status ? "on" : ""}
                  onClick={() => setStatus(t.status)}>
            {t.text}
          </button>
        ))}
      </div>
      {leases.isPending && <Loading what="leases" />}
      {leases.isError && <ErrorBox error={leases.error} onRetry={() => void leases.refetch()} />}
      {leases.data && leases.data.length === 0 && <Empty>No leases here.</Empty>}
      {leases.data && leases.data.length > 0 && (
        <section className="panel">
          <table>
            <thead>
              <tr>
                <th>Tenants</th>
                <th>Property</th>
                <th>Term</th>
                <th className="num">Rent</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {leases.data.map((l) => {
                const tenants = l.parties.filter((p) => p.role === "PRIMARY" || p.role === "CO_TENANT");
                return (
                  <tr key={l.id}>
                    <td>
                      <Link to={`/leases/${l.id}`}>{tenants.map((t) => t.email ?? t.subject).join(", ") || "Lease"}</Link>
                    </td>
                    <td>
                      <Link to={`/properties/${l.propertyId}`}>{places.get(l.propertyId) ?? "Property"}</Link>
                    </td>
                    <td>
                      {date(l.startDate)} – {date(l.endedOn ?? l.endDate)}
                      {l.moveOutDate && <div className="muted small">Moving out {date(l.moveOutDate)}</div>}
                    </td>
                    <td className="num">{money(l.monthlyRent.amount, l.monthlyRent.currency)}</td>
                    <td>
                      <StatusBadge status={l.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
