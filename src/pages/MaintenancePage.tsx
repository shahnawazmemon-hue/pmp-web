import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { usePropertyNames, useServiceRequests } from "../api/queries";
import { useOrg } from "../org/OrgProvider";
import { ReportRepair } from "./ReportRepair";
import type { Approval, RequestStatus } from "../api/types";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/ui";
import { dateTime, label } from "../lib/format";

interface Tab {
  /** In the address (?tab=), so the home page can link straight to it */
  key: string;
  status: RequestStatus | undefined;
  approval?: Approval;
  text: string;
}

const NEEDS_APPROVAL: Tab = { key: "approval", status: "OPEN", approval: "PENDING", text: "Needs approval" };

const TABS: Tab[] = [
  NEEDS_APPROVAL,
  { key: "waiting", status: "OPEN", approval: "APPROVED", text: "Waiting for a vendor" },
  { key: "assigned", status: "ASSIGNED", text: "With a vendor" },
  { key: "done", status: "COMPLETED", text: "Done" },
  { key: "all", status: undefined, text: "All" },
];

export function MaintenancePage() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t.key === params.get("tab")) ?? NEEDS_APPROVAL);
  const requests = useServiceRequests(tab.status, undefined, tab.approval);
  const places = usePropertyNames();
  const { canManage } = useOrg();
  const [reporting, setReporting] = useState(params.get("report") === "1");
  const now = Date.now();

  return (
    <>
      <PageHeader
        title="Maintenance"
        subtitle="Problems reported by tenants and staff, newest first."
        actions={
          canManage && !reporting ? (
            <button className="button primary" onClick={() => setReporting(true)}>
              Report a repair
            </button>
          ) : undefined
        }
      />
      {reporting && <ReportRepair onDone={() => setReporting(false)} />}
      <div className="segmented" role="tablist" aria-label="Request status">
        {TABS.map((t) => (
          <button key={t.text} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""}
                  onClick={() => setTab(t)}>
            {t.text}
          </button>
        ))}
      </div>
      {requests.isPending && <Loading what="requests" />}
      {requests.isError && <ErrorBox error={requests.error} onRetry={() => void requests.refetch()} />}
      {requests.data && requests.data.length === 0 && <Empty>{tab.approval === "PENDING" ? "No request is waiting for you." : "Nothing here."}</Empty>}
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
                const late = r.status === "OPEN" && r.approval !== "PENDING" && new Date(r.dispatchDueAt).getTime() < now;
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
                      {r.approval === "PENDING" ? <span className="badge warn">Needs approval</span> : <StatusBadge status={r.status} />}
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
