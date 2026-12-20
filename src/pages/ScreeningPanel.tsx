import { useState } from "react";
import {
  CHECKS,
  STATUS_TEXT,
  useCancelScreening,
  useRequestScreening,
  useSaveScreeningSettings,
  useScreeningReport,
  useScreeningSettings,
  useScreenings,
  type Screening,
  type ScreeningCheck,
} from "../api/screening";
import { ScreeningReportView } from "../components/ScreeningReportView";
import { ErrorBox, StatusBadge } from "../components/ui";
import { dateTime, money } from "../lib/format";

/**
 * Credit and background check on one application. A manager asks; the applicant agrees and pays on
 * their side; the outcome shows here, and managers can open the full report.
 */
export function ScreeningPanel({ applicationId, live, canManage }: { applicationId: string; live: boolean; canManage: boolean }) {
  const screenings = useScreenings(applicationId);
  const request = useRequestScreening(applicationId);
  const cancel = useCancelScreening(applicationId);
  const latest = screenings.data?.[0];
  const open = latest && ["AWAITING_APPLICANT", "PAYMENT_FAILED", "PAID", "ORDERED"].includes(latest.status);

  return (
    <section className="screening-panel">
      <h4>Credit and background check</h4>
      {screenings.isError && <ErrorBox error={screenings.error} />}
      {latest ? <Outcome screening={latest} canManage={canManage} /> : screenings.isSuccess && <p className="muted small">Not asked for.</p>}
      {canManage && (
        <div className="row-actions">
          {live && !open && (
            <button className="button small primary" disabled={request.isPending} onClick={() => request.mutate()}>
              {latest ? "Ask again" : "Request screening"}
            </button>
          )}
          {latest && (latest.status === "AWAITING_APPLICANT" || latest.status === "PAYMENT_FAILED") && (
            <button className="button small" disabled={cancel.isPending} onClick={() => cancel.mutate(latest.id)}>
              Cancel request
            </button>
          )}
        </div>
      )}
      {request.isError && <ErrorBox error={request.error} />}
      {cancel.isError && <ErrorBox error={cancel.error} />}
    </section>
  );
}

function Outcome({ screening: s, canManage }: { screening: Screening; canManage: boolean }) {
  const [reading, setReading] = useState(false);
  const report = useScreeningReport(s.id, reading);
  return (
    <div>
      <p>
        <StatusBadge status={s.status} /> {STATUS_TEXT[s.status]}
        {s.sample && <span className="badge warn">Sample</span>}
        <span className="muted small">
          {" "}
          · asked {dateTime(s.requestedAt)}
          {s.fee.amount > 0 && ` · applicant pays ${money(s.fee.amount, s.fee.currency)}`}
        </span>
      </p>
      {s.failure && s.status !== "COMPLETE" && <p className="muted small">{s.failure}</p>}
      {s.status === "COMPLETE" && !s.purged && (
        <ul className="screening-facts">
          {s.identityVerified != null && (
            <li className={s.identityVerified ? "" : "bad-text"}>
              {s.identityVerified ? "Identity checks out" : "Identity does not check out"}
            </li>
          )}
          {s.checks.includes("CREDIT") && <li>{s.creditScore != null ? `Credit score ${s.creditScore}` : "No credit score"}</li>}
          {s.collections != null && s.collections > 0 && <li>{s.collections} in collections</li>}
          {s.evictions != null && <li>{s.evictions === 0 ? "No evictions" : `${s.evictions} eviction record${s.evictions > 1 ? "s" : ""}`}</li>}
          {s.criminalRecords != null && (
            <li>{s.criminalRecords === 0 ? "No convictions" : `${s.criminalRecords} conviction${s.criminalRecords > 1 ? "s" : ""}`}</li>
          )}
        </ul>
      )}
      {s.purged && <p className="muted small">The report was deleted after the retention period.</p>}
      {s.adverseActionAt && <p className="muted small">The applicant was sent the decline notice on {dateTime(s.adverseActionAt)}.</p>}
      {s.status === "COMPLETE" && !s.purged && canManage && (
        <>
          <button className="button small" onClick={() => setReading((r) => !r)} aria-expanded={reading}>
            {reading ? "Hide report" : "Read the report"}
          </button>
          {reading && report.isPending && <p className="muted small">Opening…</p>}
          {reading && report.isError && <ErrorBox error={report.error} />}
          {reading && report.data && <ScreeningReportView report={report.data} />}
        </>
      )}
      {s.status === "COMPLETE" && !canManage && <p className="muted small">Managers can read the full report.</p>}
    </div>
  );
}

/** What applicants pay and what is checked, for the whole organization. */
export function ScreeningSettingsPanel({ canManage }: { canManage: boolean }) {
  const settings = useScreeningSettings();
  const save = useSaveScreeningSettings();
  const [editing, setEditing] = useState(false);
  const [fee, setFee] = useState("");
  const [checks, setChecks] = useState<ScreeningCheck[]>([]);
  if (!settings.data) return null;
  const s = settings.data;
  if (!editing) {
    return (
      <p className="muted small screening-settings">
        Screening: {s.fee.amount > 0 ? `applicants pay ${money(s.fee.amount, s.fee.currency)}` : "free for applicants"} ·{" "}
        {CHECKS.filter((c) => s.checks.includes(c.check)).map((c) => c.label.toLowerCase()).join(", ")}
        {s.sample && " · test service: sample reports only"}
        {canManage && (
          <>
            {" "}
            <button
              className="link-like"
              onClick={() => {
                setFee(String(s.fee.amount));
                setChecks(s.checks);
                setEditing(true);
              }}
            >
              Change
            </button>
          </>
        )}
      </p>
    );
  }
  return (
    <form
      className="screening-settings card"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ fee: Number(fee), currency: s.fee.currency, checks }, { onSuccess: () => setEditing(false) });
      }}
    >
      <label>
        Fee the applicant pays ({s.fee.currency})
        <input type="number" min={0} max={500} step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} required />
      </label>
      <fieldset>
        <legend>Checks</legend>
        {CHECKS.map((c) => (
          <label key={c.check} className="inline">
            <input
              type="checkbox"
              checked={checks.includes(c.check)}
              onChange={(e) => setChecks((now) => (e.target.checked ? [...now, c.check] : now.filter((x) => x !== c.check)))}
            />{" "}
            {c.label}
          </label>
        ))}
      </fieldset>
      <button className="button small primary" disabled={save.isPending || checks.length === 0}>
        Save
      </button>{" "}
      <button type="button" className="button small" onClick={() => setEditing(false)}>
        Cancel
      </button>
      {save.isError && <ErrorBox error={save.error} />}
    </form>
  );
}
