import { useState } from "react";
import { Link } from "react-router";
import { useAskPortfolio, useAssistant, type PortfolioAnswer } from "../api/assistant";
import { ErrorBox } from "../components/ui";

const EXAMPLES = ["Which units are vacant?", "Who is more than 30 days behind on rent?", "What did we spend on repairs this year?",
  "Which leases end in the next 90 days?"];

const REPORT_LINK: Record<PortfolioAnswer["source"], string | null> = {
  RENT_ROLL: "/reports", DELINQUENCY: "/reports", INCOME: "/reports", REPAIRS: "/maintenance", NONE: null,
};

/**
 * Ask about the portfolio in plain words. The assistant picks one of the reports, the server runs it
 * with your access, and the answer comes with the rows it rests on.
 */
export function AskPortfolio() {
  const assistant = useAssistant();
  const ask = useAskPortfolio();
  const [question, setQuestion] = useState("");
  const [showRows, setShowRows] = useState(false);
  if (!assistant.data?.enabled) return null;
  const a = ask.data;
  const submit = (q: string) => {
    if (!q.trim()) return;
    setQuestion(q);
    setShowRows(false);
    ask.mutate(q.trim());
  };

  return (
    <section className="panel stack ask-portfolio" aria-labelledby="ask-title">
      <h2 id="ask-title">Ask about your portfolio</h2>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
      >
        <input
          aria-label="Your question"
          placeholder="e.g. Which leases end in the next 90 days?"
          maxLength={400}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button className="button primary" disabled={ask.isPending || !question.trim()}>
          {ask.isPending ? "Looking…" : "Ask"}
        </button>
      </form>
      {!a && !ask.isPending && (
        <div className="row small">
          {EXAMPLES.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => submit(q)}>
              {q}
            </button>
          ))}
        </div>
      )}
      {ask.isError && <ErrorBox error={ask.error} />}
      {a && !ask.isPending && (
        <div className="stack" role="status">
          <p>{a.answer}</p>
          {a.figures.length > 0 && (
            <dl className="figures">
              {a.figures.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {a.table && (
            <p className="muted small">
              From the {a.table.title.toLowerCase()}, {a.period}.{" "}
              <button type="button" className="link-like" onClick={() => setShowRows(!showRows)} aria-expanded={showRows}>
                {showRows ? "Hide the rows" : `Show the rows (${a.rowsInReport})`}
              </button>
              {REPORT_LINK[a.source] && (
                <>
                  {" · "}
                  <Link to={REPORT_LINK[a.source]!}>Open the report</Link>
                </>
              )}
            </p>
          )}
          {a.table && showRows && (
            <div className="table-scroll">
              <table className="small">
                <thead>
                  <tr>
                    {a.table.headers.map((h, i) => (
                      <th key={h} className={a.table!.numeric[i] ? "num" : undefined}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...a.table.rows, ...a.table.totals].map((r, i) => (
                    <tr key={i}>
                      {r.map((c, j) => (
                        <td key={j} className={a.table!.numeric[j] ? "num" : undefined}>
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {a.rowsInReport > a.table.rows.length && (
                <p className="muted small">First {a.table.rows.length} of {a.rowsInReport} rows; the report has them all.</p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
