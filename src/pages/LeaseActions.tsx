import { useState } from "react";
import { useNavigate } from "react-router";
import { useLeaseStep } from "../api/leaseLife";
import type { Lease } from "../api/types";
import { ErrorBox } from "../components/ui";
import { date, isoDate, today } from "../lib/format";

type Form = "renew" | "notice" | "end";

/** A year more, to the day before: a lease to June 30, 2027 is renewed to June 30, 2028. */
export function aYearMore(end: string): string {
  const [y, m, d] = end.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(y + 1, m, 0).getDate(); // February 29 has no next year
  return isoDate(new Date(y + 1, m - 1, Math.min(d, lastDay)));
}

const earlier = (a: string, b: string) => (a < b ? a : b);
const later = (a: string, b: string) => (a > b ? a : b);

/** Renew an active lease, record that the tenants are moving out, or end it. Tenants can give their notice. */
export function LeaseActions({ lease, canManage }: { lease: Lease; canManage: boolean }) {
  const navigate = useNavigate();
  const step = useLeaseStep(lease.id);
  const [open, setOpen] = useState<Form>();
  const [renewTo, setRenewTo] = useState(() => aYearMore(lease.endDate));
  const [rent, setRent] = useState(String(lease.monthlyRent.amount));
  const [moveOut, setMoveOut] = useState(lease.endDate);
  const [lastDay, setLastDay] = useState(() => lease.moveOutDate ?? earlier(later(today(), lease.startDate), lease.endDate));
  const [reason, setReason] = useState("");
  const leaving = !!lease.moveOutDate;
  const past = lease.endDate < today();

  const toggle = (f: Form) => {
    step.reset();
    setOpen(open === f ? undefined : f);
  };
  const close = () => setOpen(undefined);

  return (
    <section className="panel stack" aria-labelledby="lease-next-title">
      <h2 id="lease-next-title">{canManage ? "What happens next" : "Moving out"}</h2>
      <p className="muted small">
        {leaving
          ? `Notice was given: moving out ${date(lease.moveOutDate)}. The lease ends by itself after that day.`
          : `The lease runs to ${date(lease.endDate)}.`}
      </p>
      <div className="row">
        {canManage && !leaving && (
          <button className="button small" onClick={() => toggle("renew")}>
            Renew
          </button>
        )}
        {!leaving && !past && (
          <button className="button small" onClick={() => toggle("notice")}>
            {canManage ? "Record a move-out notice" : "Give notice to move out"}
          </button>
        )}
        {canManage && (
          <button className="button small" onClick={() => toggle("end")}>
            End the lease
          </button>
        )}
      </div>

      {open === "renew" && (
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            step.mutate({ kind: "renew", endDate: renewTo, monthlyRent: rent }, { onSuccess: (draft) => navigate(`/leases/${draft.id}`) });
          }}
        >
          <label className="field">
            <span>New last day</span>
            <input type="date" required min={lease.endDate} value={renewTo} onChange={(e) => setRenewTo(e.target.value)} />
          </label>
          <label className="field">
            <span>Monthly rent ({lease.monthlyRent.currency})</span>
            <input type="number" required min="0.01" step="0.01" value={rent} onChange={(e) => setRent(e.target.value)} />
          </label>
          <button className="button small primary" disabled={step.isPending}>
            {step.isPending ? "Drafting…" : "Draft the renewal"}
          </button>
          <span className="muted small">Makes a draft lease that starts the day after this one ends. Nothing changes until you sign it.</span>
        </form>
      )}
      {open === "notice" && (
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            if (window.confirm(`Moving out ${date(moveOut)}? A notice can't be taken back here.`)) step.mutate({ kind: "notice", moveOutDate: moveOut }, { onSuccess: close });
          }}
        >
          <label className="field">
            <span>Moving out on</span>
            <input type="date" required min={later(today(), lease.startDate)} max={lease.endDate} value={moveOut} onChange={(e) => setMoveOut(e.target.value)} />
          </label>
          <button className="button small primary" disabled={step.isPending}>
            {step.isPending ? "Saving…" : canManage ? "Record it" : "Give notice"}
          </button>
          <span className="muted small">Check the lease for how much notice it asks for.</span>
        </form>
      )}
      {open === "end" && (
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            if (window.confirm(`End this lease on ${date(lastDay)}? This can't be undone.`)) {
              step.mutate({ kind: "end", lastDay, reason: reason.trim() || undefined }, { onSuccess: close });
            }
          }}
        >
          <label className="field">
            <span>Last day</span>
            <input type="date" required min={lease.startDate} max={lease.endDate} value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
          </label>
          <label className="field">
            <span>Reason (kept with the lease)</span>
            <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button className="button small danger" disabled={step.isPending}>
            {step.isPending ? "Ending…" : "End the lease"}
          </button>
          <span className="muted small">Ends it now in the system: no more rent is charged, and the tenants can only see it and pay what they owe.</span>
        </form>
      )}
      {step.isError && <ErrorBox error={step.error} />}
    </section>
  );
}
