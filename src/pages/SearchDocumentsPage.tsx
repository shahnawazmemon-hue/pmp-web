import { useState } from "react";
import { Link } from "react-router";
import { useSearchDocuments, type DocumentHit } from "../api/batch4";
import { ErrorBox, PageHeader } from "../components/ui";

const OWNER: Record<DocumentHit["ownerType"], { label: string; to: (id: string) => string }> = {
  LEASE: { label: "Lease", to: (id) => `/leases/${id}` },
  PROPERTY: { label: "Property", to: (id) => `/properties/${id}` },
  SERVICE_REQUEST: { label: "Repair", to: (id) => `/maintenance/${id}` },
  WORK_ORDER: { label: "Job", to: () => "/maintenance" },
};

/** Ask a question of every lease, bill, warranty and certificate; the answer names the files it came from. */
export function SearchDocumentsPage() {
  const search = useSearchDocuments();
  const [q, setQ] = useState("");
  const r = search.data;
  return (
    <>
      <PageHeader title="Search files" subtitle="Ask in plain words: when does the roof warranty end? Is a cat allowed at 12 Elm?" />
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) search.mutate(q.trim());
        }}
      >
        <input aria-label="Question" className="grow" maxLength={500} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="button primary" disabled={!q.trim() || search.isPending}>
          {search.isPending ? "Searching…" : "Search"}
        </button>
      </form>
      {search.error && <ErrorBox error={search.error} />}
      {r && (
        <div className="stack">
          {r.answer && (
            <section className="panel stack" aria-label="Answer">
              <p>{r.answer}</p>
              {r.sources.length > 0 && (
                <p className="muted small">From: {r.sources.map((s) => s.fileName).join(", ")}. Check the file itself before acting on it.</p>
              )}
            </section>
          )}
          {r.hits.length === 0 && <p className="muted">No file matches. Photos aren't searched; PDFs and pictures of papers are.</p>}
          {r.hits.map((h) => (
            <section key={h.documentId} className="panel" aria-label={h.fileName}>
              <div className="row spread">
                <strong>{h.fileName}</strong>
                <Link className="small-link" to={OWNER[h.ownerType].to(h.ownerId)}>
                  {OWNER[h.ownerType].label}
                </Link>
              </div>
              {h.summary && <div className="muted small">{h.summary}</div>}
              {h.snippet && <p className="small">{marked(h.snippet)}</p>}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/** «word» marks a match. */
export function marked(snippet: string) {
  return snippet.split(/(«[^»]*»)/).map((part, i) =>
    part.startsWith("«") ? <mark key={i}>{part.slice(1, -1)}</mark> : <span key={i}>{part}</span>,
  );
}
