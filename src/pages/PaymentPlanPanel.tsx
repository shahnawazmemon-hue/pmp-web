import { useState } from "react";
import {
  useAcceptPlan,
  useCancelPlan,
  usePaymentPlan,
  useProposePlan,
  useSuggestPlan,
  type Installment,
  type PaymentPlan,
} from "../api/batch3";
import { ErrorBox } from "../components/ui";
import { date, label, money } from "../lib/format";

/** Rent owed split into payments: managers propose, the tenant agrees, everyone sees how it's going. */
export function PaymentPlanPanel({ leaseId, currency, canManage, isTenant }: {
  leaseId: string;
  currency: string;
  canManage: boolean;
  isTenant: boolean;
}) {
  const plan = usePaymentPlan(leaseId);
  if (plan.isLoading) return null;
  const p = plan.data;
  if (!p && !canManage) return null;
  return (
    <section className="panel stack" id="payment-plan" aria-labelledby="plan-title">
      <h2 id="plan-title">Payment plan</h2>
      {plan.error && <ErrorBox error={plan.error} />}
      {p && (p.status === "PROPOSED" || p.status === "ACTIVE") ? (
        <Current p={p} canManage={canManage} isTenant={isTenant} />
      ) : (
        <>
          {p && <p className="muted small">The last plan was {label(p.status).toLowerCase()}.</p>}
          {canManage && <Propose leaseId={leaseId} currency={currency} />}
        </>
      )}
    </section>
  );
}

function Current({ p, canManage, isTenant }: { p: PaymentPlan; canManage: boolean; isTenant: boolean }) {
  const accept = useAcceptPlan(p.leaseId);
  const cancel = useCancelPlan(p.leaseId);
  return (
    <div className="stack">
      <div>
        <span className="badge">{label(p.status)}</span> {money(p.total, p.currency)} in {p.installments.length} payments
      </div>
      {p.note && <p>{p.note}</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Due</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {p.installments.map((i) => (
            <tr key={i.due}>
              <td>{date(i.due)}</td>
              <td>{money(Number(i.amount), p.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {p.status === "ACTIVE" && (
        <p className="small">
          Paid so far {money(p.paid ?? 0, p.currency)} of {money(p.dueSoFar ?? 0, p.currency)} due by now
          {p.nextDue && `; next payment ${date(p.nextDue)}`}.
        </p>
      )}
      <div className="row">
        {isTenant && p.status === "PROPOSED" && (
          <button className="button primary small" disabled={accept.isPending} onClick={() => accept.mutate(p.id)}>
            I agree to this plan
          </button>
        )}
        {canManage && (
          <button className="button small" disabled={cancel.isPending} onClick={() => cancel.mutate(p.id)}>
            Cancel the plan
          </button>
        )}
      </div>
      {(accept.error || cancel.error) && <ErrorBox error={accept.error ?? cancel.error} />}
    </div>
  );
}

function Propose({ leaseId, currency }: { leaseId: string; currency: string }) {
  const suggest = useSuggestPlan(leaseId);
  const propose = useProposePlan(leaseId);
  const [count, setCount] = useState(3);
  const [rows, setRows] = useState<Installment[]>([]);
  const [note, setNote] = useState("");
  const ok = rows.length > 0 && rows.every((r) => r.due && /^\d{1,12}(\.\d{1,2})?$/.test(String(r.amount)));
  return (
    <div className="stack">
      <p className="muted small">Split what's owed into payments. The tenant is asked to agree, and reminded before each one.</p>
      <div className="row">
        <label className="row">
          Payments
          <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button className="button small" disabled={suggest.isPending} onClick={() => suggest.mutate(count, { onSuccess: setRows })}>
          Split what's owed
        </button>
      </div>
      {suggest.error && <ErrorBox error={suggest.error} />}
      {rows.map((r, i) => (
        <div className="row" key={i}>
          <input
            type="date"
            aria-label="Due"
            value={r.due}
            onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, due: e.target.value } : x)))}
          />
          <input
            aria-label="Payment amount"
            inputMode="decimal"
            value={String(r.amount)}
            onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
          />
          <span className="muted small">{currency}</span>
        </div>
      ))}
      {rows.length > 0 && (
        <>
          <label>
            Note to the tenant
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button
            className="button primary small"
            disabled={!ok || propose.isPending}
            onClick={() => propose.mutate({ installments: rows, note: note.trim() || undefined }, { onSuccess: () => setRows([]) })}
          >
            Offer this plan
          </button>
        </>
      )}
      {propose.error && <ErrorBox error={propose.error} />}
    </div>
  );
}
