import { useState } from "react";
import { Link } from "react-router";
import { usePropertyNames, useServiceRequests } from "../api/queries";
import type { RequestStatus } from "../api/types";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/ui";
import { dateTime, label } from "../lib/format";

const TABS: Array<{ status: RequestStatus | undefined; text: string }> = [
  { status: "OPEN", text: "Waiting for a vendor" },
  { status: "ASSIGNED", text: "With a vendor" },
  { status: "COMPLETED", text: "Done" },
  { status: undefined, text: "All" },
];

export function MaintenancePage() {
  const [status, setStatus] = useState<RequestStatus | undefined>("OPEN");
  const requests = useServiceRequests(status);
  const places = usePropertyNames();
  const now = Date.now();

  return (
    <>
      <PageHeader title="Maintenance" subtitle="Problems reported by tenants and staff, newest first." />
      <div className="segmented" role="tablist" aria-label="Request status">
        {TABS.map((t) => (
          <button key={t.text} role="tab" aria-selected={status === t.status} className={status === t.status ? "on" : ""}
                  onClick={() => setStatus(t.status)}>
            {t.text}
          </button>
        ))}
      </div>
      {requests.isPending && <Loading what="requests" />}
      {requests.isError && <ErrorBox error={requests.error} onRetry={() => void requests.refetch()} />}
      {requests.data && requests.data.length === 0 && <Empty>Nothing here.</Empty>}
      {requests.data && requests.data.length > 0 && (
        <section className="panel">
          <table>
            <thead>
              <tr>
                <th>Problem</th>
                <th>Property</th>
                <th>Urgency</th>
                <th>Reported</th>
                <th>Dispatch by</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {requests.data.map((r) => {
                const late = r.status === "OPEN" && new Date(r.dispatchDueAt).getTime() < now;
                return (
                  <tr key={r.id}>
                    <td>
                      <Link to={`/maintenance/${r.id}`}>{r.title}</Link>
                      <div className="muted small">{label(r.category)}</div>
                    </td>
                    <td>{places.get(r.propertyId) ?? "—"}</td>
                    <td>
                      <span className={r.urgency === "EMERGENCY" ? "owed" : ""}>{label(r.urgency)}</span>
                    </td>
                    <td>{dateTime(r.createdAt)}</td>
                    <td className={late ? "owed" : ""}>
                      {r.status === "OPEN" ? dateTime(r.dispatchDueAt) : "—"}
                      {r.escalated && <div className="small">Escalated</div>}
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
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
