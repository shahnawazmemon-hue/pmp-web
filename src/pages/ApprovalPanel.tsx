import { useState } from "react";
import { useAssessment } from "../api/assessment";
import { useApprove, useReject } from "../api/queries";
import type { ServiceRequest, Trade, Urgency } from "../api/types";
import { ErrorBox } from "../components/ui";
import { dateTime, label, money } from "../lib/format";
import { TRADES } from "./VendorForm";
import "./approval.css";

const URGENCIES: Urgency[] = ["EMERGENCY", "URGENT", "ROUTINE"];
const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

/**
 * A tenant's request waits here until a manager lets it go to providers. The manager can correct the trade and
 * urgency (the assistant's reading is offered as a starting point), cap what may be spent, or turn it down.
 */
export function ApprovalPanel({ request, canDecide }: { request: ServiceRequest; canDecide: boolean }) {
  const approval = request.approval ?? "APPROVED";
  if (approval === "PENDING") return canDecide ? <Decide request={request} /> : <Waiting />;
  return <Decided request={request} />;
}

function Waiting() {
  return (
    <section className="panel approval pending">
      <h2>Waiting for approval</h2>
      <p className="muted">A manager has to approve this request before it goes to a provider.</p>
    </section>
  );
}

function Decided({ request: r }: { request: ServiceRequest }) {
  if (r.approval === "REJECTED") {
    return (
      <section className="panel approval rejected">
        <h2>Turned down</h2>
        {r.decisionNote && <p>{r.decisionNote}</p>}
        <p className="muted small">
          {r.decidedAt && dateTime(r.decidedAt)} by <span className="mono">{r.decidedBy}</span>
        </p>
      </section>
    );
  }
  if (!r.decidedBy) return null; // requests from before approvals existed
  return (
    <p className="approval-line muted small">
      Approved {r.decidedAt && dateTime(r.decidedAt)} by <span className="mono">{r.decidedBy}</span>
      {r.costLimit && <> · spend up to {money(r.costLimit.amount, r.costLimit.currency)}</>}
      {r.decisionNote && <> · “{r.decisionNote}”</>}
    </p>
  );
}

function Decide({ request: r }: { request: ServiceRequest }) {
  const assessment = useAssessment(r.id);
  const approve = useApprove(r.id);
  const reject = useReject(r.id);
  const suggested = assessment.data?.status === "DONE" ? assessment.data : undefined;

  const [category, setCategory] = useState<Trade | "">("");
  const [urgency, setUrgency] = useState<Urgency | "">("");
  const [costLimit, setCostLimit] = useState("");
  const [note, setNote] = useState("");
  const [turningDown, setTurningDown] = useState(false);
  const [reason, setReason] = useState("");

  const trade = category || r.category;
  const level = urgency || r.urgency;
  const badAmount = costLimit !== "" && !AMOUNT.test(costLimit.trim());
  const busy = approve.isPending || reject.isPending;
  const suggestTrade = suggested?.trade && suggested.trade !== trade ? (suggested.trade as Trade) : undefined;
  const suggestUrgency = suggested?.urgency && suggested.urgency !== level ? suggested.urgency : undefined;

  return (
    <section className="panel approval pending" aria-labelledby="approval-title">
      <h2 id="approval-title">Needs your approval</h2>
      <p className="muted small">
        No provider sees this request until you approve it.
        {suggested?.costHigh && suggested.costLow && (
          <>
            {" "}The assistant puts it at {money(suggested.costLow.amount, suggested.costLow.currency)} –{" "}
            {money(suggested.costHigh.amount, suggested.costHigh.currency)}.
          </>
        )}
      </p>

      {!turningDown && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (badAmount) return;
            approve.mutate({
              category: trade !== r.category ? trade : undefined,
              urgency: level !== r.urgency ? level : undefined,
              costLimit: costLimit.trim(),
              note,
            });
          }}
        >
          <div className="approval-grid">
            <label className="field">
              <span>Trade</span>
              <select value={trade} onChange={(e) => setCategory(e.target.value as Trade)}>
                {TRADES.map((t) => (
                  <option key={t} value={t}>
                    {label(t)}
                  </option>
                ))}
              </select>
              {suggestTrade && (
                <button type="button" className="link small" onClick={() => setCategory(suggestTrade)}>
                  Assistant suggests {label(suggestTrade)}
                </button>
              )}
            </label>
            <label className="field">
              <span>Urgency</span>
              <select value={level} onChange={(e) => setUrgency(e.target.value as Urgency)}>
                {URGENCIES.map((u) => (
                  <option key={u} value={u}>
                    {label(u)}
                  </option>
                ))}
              </select>
              {suggestUrgency && (
                <button type="button" className="link small" onClick={() => setUrgency(suggestUrgency)}>
                  Assistant suggests {label(suggestUrgency)}
                </button>
              )}
            </label>
            <label className="field">
              <span>Spend up to (optional, USD)</span>
              <input
                inputMode="decimal"
                placeholder={suggested?.costHigh ? String(suggested.costHigh.amount) : "500"}
                value={costLimit}
                aria-invalid={badAmount}
                onChange={(e) => setCostLimit(e.target.value)}
              />
              {badAmount && <span className="field-error">Enter an amount like 450 or 450.00.</span>}
            </label>
          </div>
          <label className="field">
            <span>Note for the provider (optional)</span>
            <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {approve.isError && <ErrorBox error={approve.error} />}
          <div className="actions">
            <button type="submit" className="button primary" disabled={busy || badAmount}>
              {approve.isPending ? "Approving…" : "Approve and find a provider"}
            </button>
            <button type="button" className="button" disabled={busy} onClick={() => setTurningDown(true)}>
              Turn down
            </button>
          </div>
        </form>
      )}

      {turningDown && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) reject.mutate(reason.trim());
          }}
        >
          <label className="field">
            <span>Why? The tenant sees this.</span>
            <textarea
              rows={3}
              maxLength={1000}
              autoFocus
              value={reason}
              placeholder="For example: this is the tenant's responsibility under the lease."
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {reject.isError && <ErrorBox error={reject.error} />}
          <div className="actions">
            <button type="submit" className="button danger" disabled={busy || !reason.trim()}>
              {reject.isPending ? "Turning down…" : "Turn down the request"}
            </button>
            <button type="button" className="button" disabled={busy} onClick={() => setTurningDown(false)}>
              Back
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
