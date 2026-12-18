import { useApplicantSummary } from "../api/assistant";
import { ErrorBox } from "../components/ui";

const TONE = { OK: "good", CHECK: "warn", MISSING: "neutral" } as const;
const WORD = { OK: "OK", CHECK: "Check", MISSING: "Missing" } as const;

/**
 * Help reviewing an application: checks against the listing, then the assistant's neutral summary,
 * what to verify and what to ask. It never recommends a decision; the manager makes it.
 */
export function ApplicantSummaryPanel({ applicationId }: { applicationId: string }) {
  const summary = useApplicantSummary(applicationId);
  const s = summary.data;
  return (
    <div className="stack applicant-summary">
      <div className="row">
        <button className="button small" disabled={summary.isPending} onClick={() => summary.mutate()}>
          {summary.isPending ? "Checking…" : s ? "Check again" : "Check this application"}
        </button>
        {!s && <span className="muted small">Compares it with the listing and sums it up. You decide.</span>}
      </div>
      {summary.isError && <ErrorBox error={summary.error} />}
      {s && (
        <div className="stack small" role="status">
          <ul className="checks">
            {s.checks.map((c) => (
              <li key={c.topic}>
                <span className={`badge ${TONE[c.verdict]}`}>{WORD[c.verdict]}</span> <strong>{c.topic}:</strong> {c.text}
              </li>
            ))}
          </ul>
          {s.summary && <p>{s.summary}</p>}
          {s.verify.length > 0 && <p>Verify: {s.verify.join(" · ")}</p>}
          {s.questions.length > 0 && (
            <>
              <p>Questions to ask:</p>
              <ul>
                {s.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </>
          )}
          {s.note && <p className="owed">{s.note}</p>}
          <p className="muted">
            Decide on the same standards for every applicant. The assistant never sees who they are, and its view can be wrong.
          </p>
        </div>
      )}
    </div>
  );
}
