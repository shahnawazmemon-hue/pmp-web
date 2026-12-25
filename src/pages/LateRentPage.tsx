import { useState } from "react";
import { Link } from "react-router";
import { useAtRisk, useReminderDraft, type AtRisk } from "../api/batch3";
import { useSendNotice } from "../api/notices";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { useOrg } from "../org/OrgProvider";
import { label, money } from "../lib/format";
import { LateFeeSettings } from "./LateFeeSettings";

const LEVEL = { HIGH: "bad", MEDIUM: "warn", LOW: "" } as const;

/** Leases that are behind or may fall behind, with the reasons, a kind reminder to send, and a link to offer a plan. */
export function LateRentPage() {
  const [all, setAll] = useState(false);
  const list = useAtRisk(all);
  const { canManage } = useOrg();
  return (
    <>
      <PageHeader title="Late rent" subtitle="Who is behind or may fall behind, and why. Reach out early and kindly." />
      {canManage && <LateFeeSettings />}
      <label className="row small">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show every active lease
      </label>
      {list.isLoading && <Loading />}
      {list.error && <ErrorBox error={list.error} />}
      {list.data && list.data.length === 0 && <Empty>Nobody looks behind on rent.</Empty>}
      {list.data && list.data.length > 0 && (
        <div className="stack">
          {list.data.map((r) => (
            <Row key={r.leaseId} r={r} />
          ))}
        </div>
      )}
      <p className="muted small">
        The reasons come from payments only: overdue rent, recent late fees, failed payments and autopay. Nothing about who
        the tenant is goes into it.
      </p>
    </>
  );
}

function Row({ r }: { r: AtRisk }) {
  const draft = useReminderDraft(r.leaseId);
  const send = useSendNotice({ leaseId: r.leaseId });
  const [text, setText] = useState<{ title: string; body: string }>();
  return (
    <section className="panel stack" aria-label={r.address}>
      <div className="row spread">
        <div>
          <Link to={`/leases/${r.leaseId}`}>
            <strong>{r.address}</strong>
          </Link>
          <div className="muted small">{r.tenants.join(", ")}</div>
        </div>
        <span className={`badge ${LEVEL[r.level]}`}>{label(r.level)}</span>
      </div>
      {r.overdue > 0 && (
        <div>
          {money(r.overdue, r.currency)} overdue{r.daysLate > 0 && `, ${r.daysLate} days late`}
        </div>
      )}
      <ul className="small">
        {r.reasons.map((x) => (
          <li key={x.code}>{x.text}</li>
        ))}
      </ul>
      {r.plan && <div className="small">Payment plan: {label(r.plan.status)}</div>}
      <div className="row">
        {!text && (
          <button
            className="button small"
            disabled={draft.isPending}
            onClick={() => draft.mutate(undefined, { onSuccess: (d) => setText({ title: d.title, body: d.body }) })}
          >
            {draft.isPending ? "Writing…" : "Draft a reminder"}
          </button>
        )}
        {!r.plan && (
          <Link className="button small" to={`/leases/${r.leaseId}#payment-plan`}>
            Offer a payment plan
          </Link>
        )}
      </div>
      {draft.error && <ErrorBox error={draft.error} />}
      {text && (
        <div className="stack">
          <label>
            Title
            <input value={text.title} onChange={(e) => setText({ ...text, title: e.target.value })} />
          </label>
          <label>
            Message
            <textarea rows={6} value={text.body} onChange={(e) => setText({ ...text, body: e.target.value })} />
          </label>
          <div className="row">
            <button
              className="button primary small"
              disabled={send.isPending || !text.title.trim() || !text.body.trim()}
              onClick={() => send.mutate({ ...text, urgent: false }, { onSuccess: () => setText(undefined) })}
            >
              Send to the tenants
            </button>
            <button className="button small" onClick={() => setText(undefined)}>
              Discard
            </button>
          </div>
          {send.error && <ErrorBox error={send.error} />}
        </div>
      )}
      {send.isSuccess && <p className="small">Sent.</p>}
    </section>
  );
}
