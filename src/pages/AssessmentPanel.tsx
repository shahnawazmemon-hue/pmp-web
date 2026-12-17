import { useAssess, useAssessment } from "../api/assessment";
import { ErrorBox } from "../components/ui";
import { label, money } from "../lib/format";
import "./assessment.css";

/**
 * The assistant's reading of the request, for the manager: what it is, how urgent, how to stay safe,
 * a likely cost. A suggestion; the manager decides.
 */
export function AssessmentPanel({ requestId, canAsk }: { requestId: string; canAsk: boolean }) {
  const assessment = useAssessment(requestId);
  const assess = useAssess(requestId);
  const a = assessment.data;

  const ask = canAsk && (
    <button className="button small" disabled={assess.isPending || a?.status === "PENDING"} onClick={() => assess.mutate()}>
      {assess.isPending ? "Asking…" : a ? "Read the photos again" : "Have the assistant read the photos"}
    </button>
  );

  return (
    <section className="panel assessment">
      <h2>
        Assistant's first look {ask}
      </h2>
      {assess.isError && <ErrorBox error={assess.error} />}
      {assessment.isError && <ErrorBox error={assessment.error} />}
      {!a && !assessment.isPending && <p className="muted">Not read yet. It needs at least one photo or video on the request.</p>}
      {a?.status === "OFF" && <p className="muted">No assistant is set up (deploy/lan/assistant-key.sh).</p>}
      {a?.status === "PENDING" && <p className="muted">Reading {a.mediaCount} picture{a.mediaCount === 1 ? "" : "s"}…</p>}
      {a?.status === "FAILED" && <p className="muted">It could not read them: {a.error}</p>}
      {a?.status === "DONE" && (
        <>
          {a.safety.length > 0 && (
            <div className="notice error" role="alert">
              <ul className="safety">
                {a.safety.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          <p>{a.summary}</p>
          <dl className="facts">
            <dt>Trade</dt>
            <dd>{a.trade ? label(a.trade) : "—"}</dd>
            <dt>Urgency</dt>
            <dd>{a.urgency ? label(a.urgency) : "—"}</dd>
            {a.likelyCause && (
              <>
                <dt>Likely cause</dt>
                <dd>{a.likelyCause}</dd>
              </>
            )}
            {a.costLow && a.costHigh && (
              <>
                <dt>Likely cost</dt>
                <dd>
                  {money(a.costLow.amount, a.costLow.currency)} – {money(a.costHigh.amount, a.costHigh.currency)}
                </dd>
              </>
            )}
            {a.tenantAdvice && (
              <>
                <dt>Told the tenant</dt>
                <dd>{a.tenantAdvice}</dd>
              </>
            )}
            <dt>Confidence</dt>
            <dd>
              {a.confidence ? label(a.confidence) : "—"} · {a.mediaCount} picture{a.mediaCount === 1 ? "" : "s"}
            </dd>
          </dl>
          <p className="muted small">A suggestion from the photos; check it before acting.</p>
        </>
      )}
    </section>
  );
}
