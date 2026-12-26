import { useState } from "react";
import { useRiskFlags, type RiskFlag } from "../api/risk";
import { Link, useSearchParams } from "react-router";
import { useBillAction, useBills, type BillAction } from "../api/queries";
import type { Bill, BillStatus } from "../api/types";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/ui";
import { date, label, money, today } from "../lib/format";
import { usePriceCheck } from "../api/assistant";
import { PriceCheckPanel } from "./PriceCheckPanel";

const TABS: Array<{ status: BillStatus | undefined; text: string }> = [
  { status: "PENDING_APPROVAL", text: "To approve" },
  { status: "APPROVED", text: "To pay" },
  { status: "PAYING", text: "Being paid" },
  { status: "PAID", text: "Paid" },
  { status: "REJECTED", text: "Rejected" },
  { status: undefined, text: "All" },
];

export function BillsPage() {
  const { org } = useOrg();
  // A homeowner has nobody to approve their own bills for: they pay them, or refuse
  const household = org.kind === "HOUSEHOLD";
  const tabs = household ? TABS.filter((t) => t.status !== "PENDING_APPROVAL") : TABS;
  const [params] = useSearchParams();
  const asked = params.get("status");
  const [status, setStatus] = useState<BillStatus | undefined>(() =>
    asked === "ALL" ? undefined : (tabs.find((t) => t.status === asked)?.status ?? tabs[0]!.status));
  const bills = useBills(status);
  // One question for the whole list: which of these bills look wrong
  const flags = useRiskFlags({ status: "OPEN", subjectType: "BILL" });
  const risky = new Map((Array.isArray(flags.data) ? flags.data : []).filter((f) => f.level !== "LOW").map((f) => [f.subjectId, f]));

  return (
    <>
      <PageHeader
        title={household ? "Repair bills" : "Vendor bills"}
        subtitle={
          household
            ? "From the pros who did your repairs. Pay through the app, or record a payment made another way."
            : "Invoices from completed work orders. Approve them, then pay through the app or record a payment made another way."
        }
      />
      <div className="segmented" role="tablist" aria-label="Bill status">
        {tabs.map((t) => (
          <button
            key={t.text}
            role="tab"
            aria-selected={status === t.status}
            className={status === t.status ? "on" : ""}
            onClick={() => setStatus(t.status)}
          >
            {t.text}
          </button>
        ))}
      </div>

      {bills.isPending && <Loading what="bills" />}
      {bills.isError && <ErrorBox error={bills.error} onRetry={() => void bills.refetch()} />}
      {bills.data && bills.data.length === 0 && <Empty>No bills here.</Empty>}
      {bills.data && bills.data.length > 0 && (
        <section className="panel">
          <table>
            <thead>
              <tr>
                <th>Vendor</th>
                <th>Property</th>
                <th>Invoiced</th>
                <th>Due</th>
                <th className="num">Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {bills.data.map((b) => (
                <BillRow key={b.id} bill={b} risk={risky.get(b.id)} />
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

type Form = "reject" | "record" | "price" | null;

export function BillRow({ bill, risk }: { bill: Bill; risk?: RiskFlag }) {
  const { canManage } = useOrg();
  const action = useBillAction();
  const [form, setForm] = useState<Form>(null);
  const overdue = bill.status !== "PAID" && bill.status !== "REJECTED" && bill.dueDate < today();

  const run = (a: BillAction) => action.mutate({ billId: bill.id, action: a }, { onSuccess: () => setForm(null) });
  const price = usePriceCheck(bill.id);

  return (
    <>
      <tr>
        <td>
          {bill.vendorName ?? "—"}
          {risk && (
            <>
              {" "}
              <Link to="/risk" className={`badge ${risk.level === "HIGH" ? "bad" : "warn"}`} title={risk.reasons.map((r) => r.text).join("\n")}>
                Possible fraud
              </Link>
            </>
          )}
        </td>
        <td>
          <Link to={`/properties/${bill.propertyId}`}>View</Link>
        </td>
        <td>{date(bill.invoicedOn)}</td>
        <td className={overdue ? "owed" : ""}>{date(bill.dueDate)}</td>
        <td className="num">{money(bill.amount.amount, bill.amount.currency)}</td>
        <td>
          <StatusBadge status={bill.status} />
          {bill.status === "PAID" && (
            <div className="muted small">
              {label(bill.paymentMethod)}
              {bill.paymentReference && bill.paymentMethod !== "PAYOUT" ? ` ${bill.paymentReference}` : ""} on{" "}
              {date(bill.paidOn)}
            </div>
          )}
          {bill.status === "REJECTED" && <div className="muted small">{bill.rejectionReason}</div>}
        </td>
        <td className="actions-cell">
          {canManage && (
            <>
              {bill.status === "PENDING_APPROVAL" && (
                <button className="button small primary" disabled={action.isPending} onClick={() => run({ kind: "approve" })}>
                  Approve
                </button>
              )}
              {bill.status === "PENDING_APPROVAL" && bill.requestId && (
                <button
                  className="button small"
                  disabled={price.isPending}
                  onClick={() => {
                    setForm("price");
                    if (!price.data) price.mutate();
                  }}
                >
                  {price.isPending ? "Checking…" : "Check the price"}
                </button>
              )}
              {bill.status === "APPROVED" && (
                <>
                  <button className="button small primary" disabled={action.isPending} onClick={() => run({ kind: "pay" })}>
                    Pay
                  </button>
                  <button className="button small" onClick={() => setForm(form === "record" ? null : "record")}>
                    Paid another way
                  </button>
                </>
              )}
              {(bill.status === "PENDING_APPROVAL" || bill.status === "APPROVED") && (
                <button className="button small" onClick={() => setForm(form === "reject" ? null : "reject")}>
                  Reject
                </button>
              )}
              {bill.status === "PAYING" && (
                <button className="button small" disabled={action.isPending} onClick={() => run({ kind: "cancel-payment" })}>
                  Cancel payout
                </button>
              )}
            </>
          )}
        </td>
      </tr>
      {(form || action.isError || price.isError) && (
        <tr className="subrow">
          <td colSpan={7}>
            {action.isError && <ErrorBox error={action.error} />}
            {price.isError && <ErrorBox error={price.error} />}
            {form === "price" && price.data && <PriceCheckPanel check={price.data} currency={bill.amount.currency} />}
            {form === "reject" && <RejectForm busy={action.isPending} onSubmit={(reason) => run({ kind: "reject", reason })} />}
            {form === "record" && (
              <RecordPaymentForm
                busy={action.isPending}
                onSubmit={(method, reference, paidOn) => run({ kind: "record-payment", method, reference, paidOn })}
              />
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function RejectForm({ busy, onSubmit }: { busy: boolean; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(reason.trim());
      }}
    >
      <input
        aria-label="Why the bill is rejected"
        placeholder="Why? The vendor sees this."
        maxLength={500}
        required
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <button className="button small danger" disabled={busy || !reason.trim()}>
        Reject bill
      </button>
    </form>
  );
}

type Manual = "CHECK" | "BANK_TRANSFER" | "CASH" | "CARD" | "OTHER";

function RecordPaymentForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (method: Manual, reference: string, paidOn: string) => void;
}) {
  const [method, setMethod] = useState<Manual>("CHECK");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(method, reference.trim(), paidOn);
      }}
    >
      <select aria-label="How it was paid" value={method} onChange={(e) => setMethod(e.target.value as Manual)}>
        <option value="CHECK">Check</option>
        <option value="BANK_TRANSFER">Bank transfer</option>
        <option value="CARD">Card, or PayPal/Venmo business</option>
        <option value="CASH">Cash</option>
        <option value="OTHER">Other</option>
      </select>
      <input
        aria-label="Reference"
        placeholder="Check number or reference"
        maxLength={100}
        value={reference}
        onChange={(e) => setReference(e.target.value)}
      />
      <input aria-label="Paid on" type="date" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
      <button className="button small primary" disabled={busy}>
        Record payment
      </button>
    </form>
  );
}
