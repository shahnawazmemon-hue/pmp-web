import { useState } from "react";
import { useCompareQuotes } from "../api/batch3";
import { useAssistant } from "../api/assistant";
import { useDocuments } from "../api/queries";
import { ErrorBox } from "../components/ui";
import { money } from "../lib/format";

/** Vendors' quotes on a repair side by side: totals, what each leaves out, and what to ask. The manager chooses. */
export function QuoteCompare({ requestId }: { requestId: string }) {
  const assistant = useAssistant();
  const docs = useDocuments("SERVICE_REQUEST", requestId);
  const compare = useCompareQuotes();
  const [picked, setPicked] = useState<string[]>([]);
  const files = (docs.data ?? []).filter((d) => d.status === "AVAILABLE" && d.kind !== "VIDEO");
  if (!assistant.data?.enabled || files.length < 2) return null;
  const c = compare.data;
  return (
    <section className="panel stack" aria-labelledby="quotes-title">
      <h2 id="quotes-title">Compare quotes</h2>
      <p className="muted small">Pick 2 to 4 quotes attached to this repair.</p>
      <div className="stack">
        {files.map((d) => (
          <label key={d.id} className="row small">
            <input
              type="checkbox"
              checked={picked.includes(d.id)}
              disabled={!picked.includes(d.id) && picked.length >= 4}
              onChange={(e) => setPicked(e.target.checked ? [...picked, d.id] : picked.filter((x) => x !== d.id))}
            />
            {d.fileName}
          </label>
        ))}
      </div>
      <button className="button small" disabled={picked.length < 2 || compare.isPending} onClick={() => compare.mutate(picked)}>
        {compare.isPending ? "Reading the quotes…" : "Compare"}
      </button>
      {compare.error && <ErrorBox error={compare.error} />}
      {c && (
        <div className="stack">
          <table className="table">
            <thead>
              <tr>
                <th>Vendor</th>
                <th>Total</th>
                <th>Warranty</th>
                <th>Can start</th>
                <th>Not included</th>
              </tr>
            </thead>
            <tbody>
              {c.quotes.map((q) => (
                <tr key={q.documentId}>
                  <td>
                    {q.vendor ?? "Unknown"} {c.cheapest === q.documentId && <span className="badge good">Lowest</span>}
                  </td>
                  <td>{q.total != null ? money(q.total, q.currency) : "—"}</td>
                  <td>{q.warranty ?? "—"}</td>
                  <td>{q.startBy ?? "—"}</td>
                  <td className="small">{q.exclusions.join("; ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {c.differences.length > 0 && (
            <>
              <h3>Differences</h3>
              <ul>
                {c.differences.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </>
          )}
          {c.questions.length > 0 && (
            <>
              <h3>Worth asking</h3>
              <ul>
                {c.questions.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </>
          )}
          <p className="muted small">Drafted by the assistant from the quotes; check them before choosing.</p>
        </div>
      )}
    </section>
  );
}
