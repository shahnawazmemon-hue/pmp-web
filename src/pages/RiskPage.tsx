import { useState } from "react";
import { Link } from "react-router";
import { riskLink, useReviewFlag, useRiskFlags, type RiskFlag, type RiskStatus } from "../api/risk";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { dateTime } from "../lib/format";
import { useOrg } from "../org/OrgProvider";

const TABS: { status?: RiskStatus; text: string }[] = [
  { status: "OPEN", text: "To review" },
  { status: "CONFIRMED", text: "Confirmed" },
  { status: "CLEARED", text: "Cleared" },
  { text: "All" },
];

const LEVEL: Record<string, string> = { HIGH: "bad", MEDIUM: "warn", LOW: "neutral" };

/**
 * Possible fraud across the organization, worst first: bills, jobs, repairs, applications, listings
 * and payments, each with its reasons. Nothing has been blocked; a manager clears a false alarm or
 * confirms it, with a note for the record.
 */
export function RiskPage() {
  const [tab, setTab] = useState(TABS[0]!);
  const flags = useRiskFlags({ status: tab.status });
  return (
    <>
      <PageHeader title="Fraud review"
        subtitle="What looks wrong, found by fixed checks and the assistant. Nothing is blocked: you decide." />
      <div className="segmented" role="tablist" aria-label="Review status">
        {TABS.map((t) => (
          <button key={t.text} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
            {t.text}
          </button>
        ))}
      </div>
      {flags.isPending && <Loading what="flags" />}
      {flags.isError && <ErrorBox error={flags.error} />}
      {flags.data?.length === 0 && <Empty>{tab.status === "OPEN" ? "Nothing to review." : "None."}</Empty>}
      <div className="stack">
        {flags.data?.map((f) => <FlagCard key={f.id} flag={f} />)}
      </div>
    </>
  );
}

const KIND: Record<string, string> = {
  BILL: "Vendor bill", WORK_ORDER: "Job", SERVICE_REQUEST: "Repair request", APPLICATION: "Application",
  LISTING: "Listing", LEASE: "Payments",
};

export function FlagCard({ flag }: { flag: RiskFlag }) {
  const { canManage } = useOrg();
  const review = useReviewFlag();
  const [note, setNote] = useState("");
  const link = riskLink(flag);
  return (
    <section className="panel stack" aria-label={flag.title}>
      <div className="row">
        <div>
          <span className={`badge ${LEVEL[flag.level] ?? "neutral"}`}>{flag.level === "HIGH" ? "High risk" : flag.level === "MEDIUM" ? "Medium risk" : "Low risk"} · {flag.score}</span>{" "}
          <span className="muted small">{KIND[flag.subjectType]}</span>
          <h3 className="flag-title">{link ? <Link to={link}>{flag.title}</Link> : flag.title}</h3>
        </div>
        <span className="muted small">{dateTime(flag.updatedAt)}</span>
      </div>
      <ul className="small">
        {flag.reasons.map((r) => (
          <li key={r.code}>{r.text}</li>
        ))}
      </ul>
      {flag.status !== "OPEN" && (
        <p className="muted small">
          {flag.status === "CLEARED" ? "Cleared" : "Confirmed as fraud"}
          {flag.reviewedAt && ` on ${dateTime(flag.reviewedAt)}`}
          {flag.reviewNote && `: ${flag.reviewNote}`}
        </p>
      )}
      {flag.status === "OPEN" && canManage && (
        <div className="row">
          <input aria-label="Note" placeholder="Note for the record (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions">
            <button className="button small" disabled={review.isPending}
              onClick={() => review.mutate({ id: flag.id, decision: "CLEAR", note })}>Not fraud</button>
            <button className="button small danger" disabled={review.isPending}
              onClick={() => review.mutate({ id: flag.id, decision: "CONFIRM", note })}>Confirm fraud</button>
          </div>
        </div>
      )}
      {review.isError && <ErrorBox error={review.error} />}
    </section>
  );
}

/** A small "Possible fraud" mark for a page about one thing, linking to the review. */
export function RiskBadge({ type, id }: { type: RiskFlag["subjectType"]; id: string }) {
  const { isStaff } = useOrg();
  const flags = useRiskFlags({ subjectType: type, subjectId: id }, isStaff);
  const f = flags.data?.find((x) => x.status === "OPEN" && x.level !== "LOW");
  if (!f) return null;
  return (
    <Link to="/risk" className={`badge ${LEVEL[f.level]}`} title={f.reasons.map((r) => r.text).join("\n")}>
      Possible fraud: {f.level === "HIGH" ? "high" : "medium"} risk
    </Link>
  );
}
