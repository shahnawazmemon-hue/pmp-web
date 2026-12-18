import { useState } from "react";
import { Link } from "react-router";
import { useAssistant, useExplainRepeat, useWarnings, type Warning } from "../api/assistant";
import { ErrorBox } from "../components/ui";

const KIND: Record<Warning["kind"], string> = {
  REPEAT_REPAIR: "Repeat repair",
  LATE_RENT: "Late rent",
  FAILED_PAYMENTS: "Failed payment",
  RENEWAL: "Renewal",
};

/** Early warnings on the dashboard: the same repair coming back, rent falling behind, failed payments, renewals. */
export function WarningsPanel() {
  const warnings = useWarnings();
  const [all, setAll] = useState(false);
  if (warnings.isPending) return null;
  const list = warnings.data ?? [];
  const shown = all ? list : list.slice(0, 6);

  return (
    <section className="panel stack" aria-labelledby="warnings-title">
      <h2 id="warnings-title">Worth a look {list.length > 0 && <span className="muted small">({list.length})</span>}</h2>
      {warnings.isError && <ErrorBox error={warnings.error} />}
      {warnings.data && list.length === 0 && <p className="muted">Nothing needs attention right now.</p>}
      {shown.length > 0 && (
        <ul className="warnings">
          {shown.map((w) => (
            <WarningItem key={`${w.kind}:${w.link}:${w.title}`} warning={w} />
          ))}
        </ul>
      )}
      {list.length > 6 && (
        <button className="link-like small" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      )}
    </section>
  );
}

function WarningItem({ warning: w }: { warning: Warning }) {
  const assistant = useAssistant();
  const explain = useExplainRepeat();
  return (
    <li>
      <span className={`badge ${w.severity === "HIGH" ? "bad" : "warn"}`}>{KIND[w.kind]}</span>{" "}
      <Link to={w.link}>{w.title}</Link>
      <div className="muted small">{w.detail}</div>
      {w.kind === "REPEAT_REPAIR" && assistant.data?.enabled && (
        <div className="small">
          {!explain.data && (
            <button className="link-like" disabled={explain.isPending} onClick={() => explain.mutate(w.requestIds)}>
              {explain.isPending ? "Thinking…" : "What might be behind it?"}
            </button>
          )}
          {explain.data && (
            <p role="status">
              {explain.data.sameProblem ? "Looks like the same problem. " : "Probably separate problems. "}
              {explain.data.note}
            </p>
          )}
          {explain.isError && <ErrorBox error={explain.error} />}
        </div>
      )}
    </li>
  );
}
