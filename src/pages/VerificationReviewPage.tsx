import { useState } from "react";
import { useDecide, useReviewQueue, type Waiting } from "../api/verification";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { date } from "../lib/format";

const SUGGESTION = { MATCH: "good", MISMATCH: "bad", UNSURE: "warn" } as const;

/** PMP's reviewers: ownership documents and licences waiting, oldest first. The assistant's reading is advice. */
export function VerificationReviewPage() {
  const queue = useReviewQueue();
  return (
    <>
      <PageHeader title="Verification review" subtitle="Decide each claim yourself: open the document or the state's register." />
      {queue.isLoading && <Loading />}
      {queue.error && <ErrorBox error={queue.error} />}
      {queue.data && queue.data.length === 0 && <Empty>Nothing waiting.</Empty>}
      <div className="stack">
        {queue.data?.map((w) => (
          <Item key={w.check.id} w={w} />
        ))}
      </div>
    </>
  );
}

function Item({ w }: { w: Waiting }) {
  const decide = useDecide();
  const [note, setNote] = useState("");
  const c = w.check;
  const f = c.findings;
  return (
    <section className="panel stack" aria-label={w.organization}>
      <div className="row spread">
        <div>
          <strong>{w.organization}</strong> ·{" "}
          {c.kind === "OWNERSHIP" ? `owns ${c.address ?? "a property"}` : `${c.licenseState} licence ${c.licenseNumber} (${c.claimedName})`}
          <div className="muted small">
            Sent {date(c.createdAt)}. Verified names: {w.verifiedNames.length ? w.verifiedNames.join(", ") : "none"}.
          </div>
        </div>
        {c.suggestion && <span className={`badge ${SUGGESTION[c.suggestion]}`}>Suggests {c.suggestion.toLowerCase()}</span>}
      </div>
      {c.kind === "OWNERSHIP" && (
        <div className="small">
          {f.kind && <div>Reads as: {f.kind.toLowerCase().replace(/_/g, " ")}{f.issuer ? `, from ${f.issuer}` : ""}{f.dated ? `, dated ${f.dated}` : ""}</div>}
          {f.owners && f.owners.length > 0 && <div>Owners on it: {f.owners.join("; ")}</div>}
          {f.address && <div>Address on it: {f.address}</div>}
          {w.documentUrl && (
            <a href={w.documentUrl} target="_blank" rel="noreferrer">
              Open the document
            </a>
          )}
        </div>
      )}
      {f.reasons && (
        <ul className="small">
          {f.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
          {f.concerns?.map((r) => (
            <li key={r}>⚠ {r}</li>
          ))}
        </ul>
      )}
      <label>
        Note to the organization (needed to reject)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      </label>
      <div className="row">
        <button className="button primary small" disabled={decide.isPending} onClick={() => decide.mutate({ id: c.id, approve: true, note: note.trim() || undefined })}>
          Approve
        </button>
        <button className="button small" disabled={decide.isPending || !note.trim()} onClick={() => decide.mutate({ id: c.id, approve: false, note: note.trim() })}>
          Reject
        </button>
      </div>
      {decide.error && <ErrorBox error={decide.error} />}
    </section>
  );
}
