import { useVendorAdvice } from "../api/batch6";
import { useState } from "react";
import { ClaimPanel } from "./ClaimPanel";
import { RiskBadge } from "./RiskPage";
import { Link, useParams } from "react-router";
import { useAssign, usePropertyNames, useServiceRequest, useVendorMatches, useVendors, useWorkOrders } from "../api/queries";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/ui";
import { dateTime, label, money } from "../lib/format";
import { ApprovalPanel } from "./ApprovalPanel";
import { ChoosePro, TakeBack } from "./ChoosePro";
import { RepairAnalysisPanel } from "./RepairAnalysisPanel";
import { useHome } from "../api/home";
import { AssessmentPanel } from "./AssessmentPanel";
import { activeJob } from "../api/tracking";
import { MessagesPanel, TimelinePanel, VisitPanel } from "./FollowPanels";
import { JobRating, RequestPhotos } from "./RequestExtras";
import { QuoteCompare } from "./QuoteCompare";
import { JobCheckPanel } from "./JobCheckPanel";

export function RequestPage() {
  const { requestId = "" } = useParams();
  const { canManage, isStaff, org } = useOrg();
  // A homeowner's own house: nothing to approve, and they choose who comes
  const household = org.kind === "HOUSEHOLD";
  // An owner whose home someone else runs reads what the assistant makes of its repairs; they decide nothing here
  const isOwner = useHome().data?.roles.includes("OWNER") ?? false;
  const request = useServiceRequest(requestId);
  const orders = useWorkOrders(requestId);
  const job = activeJob(orders.data);
  const vendors = useVendors();
  const places = usePropertyNames();

  if (request.isPending) return <Loading what="the request" />;
  if (request.isError) return <ErrorBox error={request.error} />;
  const r = request.data;
  const vendorName = new Map((vendors.data ?? []).map((v) => [v.id, v.name]));

  return (
    <>
      <PageHeader
        title={r.title}
        subtitle={
          <>
            <StatusBadge status={r.status} /> <RiskBadge type="SERVICE_REQUEST" id={r.id} /> {label(r.urgency)} · {label(r.category)} ·{" "}
            <Link to={`/properties/${r.propertyId}`}>{places.get(r.propertyId) ?? "Property"}</Link>
            {r.leaseId && (
              <>
                {" "}
                · <Link to={`/leases/${r.leaseId}`}>Lease</Link>
              </>
            )}
          </>
        }
      />
      <section className="panel">
        <h2>Reported</h2>
        <p>{r.description || <span className="muted">No description.</span>}</p>
        <p className="muted small">
          {dateTime(r.createdAt)} by <span className="mono">{r.reportedBy}</span>
          {r.status === "OPEN" && !household && <> · dispatch by {dateTime(r.dispatchDueAt)}</>}
          {r.escalated && <> · escalated</>}
        </p>
      </section>

      {household && canManage && r.status === "OPEN" && <ChoosePro request={r} orders={orders.data ?? []} />}

      {isStaff && !household && <ApprovalPanel request={r} canDecide={canManage} />}

      <RepairAnalysisPanel requestId={r.id} finished={r.status === "COMPLETED"} canAsk={canManage || isOwner} />

      {(isStaff || isOwner) && <AssessmentPanel requestId={r.id} canAsk={isStaff || isOwner} />}

      <RequestPhotos requestId={r.id} canAdd={isStaff} />
      {canManage && <ClaimPanel requestId={r.id} />}
      {canManage && <QuoteCompare requestId={r.id} />}

      <section className="panel">
        <h2>{household ? "Who has it" : "Work orders"}</h2>
        {orders.isError && <ErrorBox error={orders.error} />}
        {orders.data && orders.data.length === 0 && <Empty>{household ? "Nobody yet." : "No vendor yet."}</Empty>}
        {orders.data && orders.data.filter((w) => w.status === "OFFERED" && w.autoOffered).length > 1 && (
          <p className="muted small">Offered to several nearby vendors at once: the first to accept gets the job.</p>
        )}
        {orders.data && orders.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>{household ? "Pro" : "Vendor"}</th>
                <th>Offered</th>
                <th className="num">Quote</th>
                <th className="num">Invoice</th>
                <th>Status</th>
                <th>Rating</th>
              </tr>
            </thead>
            <tbody>
              {orders.data.map((w) => (
                <tr key={w.id}>
                  <td>{vendorName.get(w.vendorId) ?? "—"}</td>
                  <td>
                    {dateTime(w.offeredAt)}
                    {w.autoOffered && (
                      <div className="muted small">
                        Automatic{w.status === "OFFERED" && w.answerBy && <> · answer by {dateTime(w.answerBy)}</>}
                        {w.status === "WITHDRAWN" && <> · no longer theirs</>}
                      </div>
                    )}
                  </td>
                  <td className="num">{w.quote ? money(w.quote.amount, w.quote.currency) : "—"}</td>
                  <td className="num">{w.invoice ? money(w.invoice.amount, w.invoice.currency) : "—"}</td>
                  <td>
                    <StatusBadge status={w.status} />
                    {w.notes && <div className="muted small">{w.notes}</div>}
                  </td>
                  <td>
                    <JobRating order={w} canRate={canManage} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {canManage && <TakeBack requestId={r.id} orders={orders.data ?? []} household={household} />}
      {canManage && !household && r.status === "OPEN" && <AssignVendor requestId={r.id} />}

      {canManage && job && <JobCheckPanel job={job} />}
      {job && <VisitPanel job={job} />}
      {isStaff && job && <MessagesPanel job={job} canDraft={canManage} />}
      <TimelinePanel requestId={r.id} />
    </>
  );
}

export function AssignVendor({ requestId }: { requestId: string }) {
  const matches = useVendorMatches(requestId, true);
  const assign = useAssign(requestId);
  const advice = useVendorAdvice(requestId);
  const [quote, setQuote] = useState("");
  const usual = new Map(advice.data?.options.map((o) => [o.vendorId, o]));

  return (
    <section className="panel">
      <h2>Assign a vendor</h2>
      <p className="muted small">
        Vendors with the right trade, valid licence and insurance, whose service area covers the property. Best fit first:
        how they have done on this kind of job here, their rating, distance, and whether they know the property.
      </p>
      <div className="row">
        <label className="field">
          <span>Quote (optional, USD)</span>
          <input inputMode="decimal" placeholder="350.00" value={quote} onChange={(e) => setQuote(e.target.value)} />
        </label>
      </div>
      {matches.isPending && <Loading what="vendors" />}
      {matches.isError && <ErrorBox error={matches.error} />}
      {assign.isError && <ErrorBox error={assign.error} />}
      {matches.data && matches.data.length === 0 && <Empty>No vendor can take this job. Add one with this trade.</Empty>}
      {matches.data && matches.data.length > 0 && (
        <div className="stack">
          {!advice.data && (
            <div className="row">
              <button className="button small" disabled={advice.isPending} onClick={() => advice.mutate()}>
                {advice.isPending ? "Comparing…" : "Compare prices and explain"}
              </button>
            </div>
          )}
          {advice.error && <ErrorBox error={advice.error} />}
          {advice.data && <p role="status">{advice.data.why}</p>}
        </div>
      )}
      {matches.data && matches.data.length > 0 && (
        <table>
          <tbody>
            {matches.data.map((m, i) => (
              <tr key={m.vendor.id}>
                <td>
                  {m.vendor.name}
                  {i === 0 && matches.data.length > 1 && <span className="badge good"> Best fit</span>}
                  {m.reasons && m.reasons.length > 1 && (
                    <div className="muted small">{m.reasons.filter((r) => !r.endsWith(" km away")).join(" · ")}</div>
                  )}
                </td>
                {advice.data && (
                  <td className="muted">
                    {usual.get(m.vendor.id)?.typicalBill != null
                      ? `Usually ${money(usual.get(m.vendor.id)!.typicalBill, advice.data.currency)}`
                      : "Price not known"}
                    {advice.data.cheaper === m.vendor.id && <span className="badge"> Cheaper</span>}
                  </td>
                )}
                <td className="muted">{m.distanceKm.toFixed(1)} km</td>
                <td className="muted">
                  {m.vendor.rating !== null ? `${m.vendor.rating} ★ (${m.vendor.ratingCount})` : "No ratings yet"}
                </td>
                <td>
                  <button
                    className="button small primary"
                    disabled={assign.isPending || (quote !== "" && !/^\d+(\.\d{1,2})?$/.test(quote))}
                    onClick={() => assign.mutate({ vendorId: m.vendor.id, quote: quote.trim() })}
                  >
                    Assign
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
