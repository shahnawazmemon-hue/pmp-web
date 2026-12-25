import { useState } from "react";
import { Link } from "react-router";
import { useAskLease, useHandOff, useReportRepair, type HomeAnswer, type Turn } from "../api/aiTools";
import { ErrorBox } from "../components/ui";
import { label } from "../lib/format";

interface Said extends Turn {
  answer?: HomeAnswer;
}

/**
 * A tenant's questions about their home, answered any time from their lease and the house rules. When
 * something needs fixing it fills in a repair request for them to check and send; when it can't
 * answer, they can hand the question to their manager.
 */
export function AskAboutHome({ leaseId, propertyId, unitId }: { leaseId: string; propertyId: string; unitId?: string }) {
  const ask = useAskLease(leaseId);
  const handOff = useHandOff(leaseId);
  const report = useReportRepair();
  const [question, setQuestion] = useState("");
  const [said, setSaid] = useState<Said[]>([]);
  const [handedOff, setHandedOff] = useState<string>();
  const [reported, setReported] = useState<string>();
  const history = (upTo: number) => said.slice(0, upTo).map(({ fromTenant, text }) => ({ fromTenant, text }));
  const lastQuestion = [...said].reverse().find((s) => s.fromTenant)?.text;

  function send(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    const before = history(said.length);
    setSaid((s) => [...s, { fromTenant: true, text: q }]);
    setQuestion("");
    ask.mutate(
      { question: q, history: before },
      { onSuccess: (a) => setSaid((s) => [...s, { fromTenant: false, text: a.answer, answer: a }]) },
    );
  }

  return (
    <section className="panel stack" aria-labelledby="ask-title">
      <h2 id="ask-title">Ask about your home</h2>
      <p className="muted small">Answers come from your lease and the house rules, any time. For anything else, ask your manager.</p>
      <div className="chat" aria-live="polite">
        {said.map((s, i) => (
          <div key={i} className={s.fromTenant ? "bubble mine" : "bubble"}>
            <p>{s.text}</p>
            {s.answer && s.answer.quotes.length > 0 && (
              <ul className="muted small">
                {s.answer.quotes.map((q) => (
                  <li key={q}>"{q}"</li>
                ))}
              </ul>
            )}
            {s.answer?.repair && !reported && (
              <div className="notice info small">
                <strong>Report this repair?</strong> {s.answer.repair.title} ({label(s.answer.repair.trade)},{" "}
                {s.answer.repair.urgency.toLowerCase()})
                {s.answer.repair.description && <p>{s.answer.repair.description}</p>}
                <button
                  className="button small primary"
                  disabled={report.isPending}
                  onClick={() =>
                    report.mutate(
                      {
                        propertyId,
                        unitId,
                        leaseId,
                        category: s.answer!.repair!.trade,
                        urgency: s.answer!.repair!.urgency,
                        title: s.answer!.repair!.title,
                        description: s.answer!.repair!.description,
                      },
                      { onSuccess: (r) => setReported(r.id) },
                    )
                  }
                >
                  Send repair request
                </button>
              </div>
            )}
          </div>
        ))}
        {ask.isPending && <p className="muted small">Thinking…</p>}
      </div>
      {reported && (
        <p className="notice info small" role="status">
          Repair request sent. <Link to={`/maintenance/${reported}`}>Follow it</Link>
        </p>
      )}
      {(ask.isError || report.isError) && <ErrorBox error={ask.error ?? report.error} />}
      <form className="row" onSubmit={send}>
        <input
          aria-label="Your question"
          placeholder="When is rent due? Can I have a cat? The sink is leaking…"
          value={question}
          maxLength={600}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button className="button primary small" disabled={ask.isPending || !question.trim()}>
          Ask
        </button>
      </form>
      {lastQuestion && !handedOff && (
        <button
          className="button small"
          disabled={handOff.isPending}
          onClick={() => handOff.mutate({ question: lastQuestion, history: history(said.length) }, { onSuccess: () => setHandedOff(lastQuestion) })}
        >
          Ask my manager instead
        </button>
      )}
      {handedOff && <p className="muted small" role="status">Sent to your manager. They'll reply in your inbox.</p>}
      {handOff.isError && <ErrorBox error={handOff.error} />}
    </section>
  );
}
