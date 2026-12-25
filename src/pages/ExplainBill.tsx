import { useState } from "react";
import { useExplainBill } from "../api/batch6";
import { ErrorBox } from "../components/ui";
import { money } from "../lib/format";

/** "Why is my bill higher?": the latest month against the one before, in plain words. */
export function ExplainBill({ leaseId }: { leaseId: string }) {
  const explain = useExplainBill(leaseId);
  const [question, setQuestion] = useState("");
  const e = explain.data;
  return (
    <div className="stack">
      <form
        className="row"
        onSubmit={(ev) => {
          ev.preventDefault();
          explain.mutate({ question: question.trim() || undefined });
        }}
      >
        <input
          aria-label="Question about the bill"
          placeholder="Why is my bill higher this month?"
          maxLength={500}
          value={question}
          onChange={(ev) => setQuestion(ev.target.value)}
        />
        <button className="button small" disabled={explain.isPending}>
          {explain.isPending ? "Looking…" : "Explain the bill"}
        </button>
      </form>
      {explain.error && <ErrorBox error={explain.error} />}
      {e && (
        <div className="stack" role="status">
          <p>{e.answer}</p>
          <p className="muted small">
            {e.month}: {money(e.total, e.currency)}
            {e.previousMonth && ` · ${e.previousMonth}: ${money(e.previousTotal, e.currency)}`} · Still owed: {money(e.stillOwed, e.currency)}
          </p>
          {e.model && (
            <details className="small">
              <summary>How it adds up</summary>
              <ul>
                {e.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </details>
          )}
          {e.askManager && <p className="small">The charges don't answer that fully. Ask your property manager.</p>}
        </div>
      )}
    </div>
  );
}
