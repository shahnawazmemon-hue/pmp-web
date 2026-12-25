import { useCheckWording, type WordingCheck } from "../api/aiTools";
import { ErrorBox } from "./ui";

/** What a fair housing check found, with neutral words to use instead. It never blocks: the person decides. */
export function WordingFindings({ check }: { check: WordingCheck }) {
  if (check.findings.length === 0) {
    return (
      <p className="muted small" role="status">
        No fair housing problems found{check.assistantChecked ? "" : " in the common phrases (the assistant is off)"}.
      </p>
    );
  }
  return (
    <div className="notice warn small" role="status">
      <strong>Check this wording: it could break fair housing rules.</strong>
      <ul>
        {check.findings.map((f) => (
          <li key={f.quote}>
            "{f.quote}": {f.why}
            {f.suggestion && <span className="muted"> {f.suggestion}</span>}
          </li>
        ))}
      </ul>
      <span className="muted">Describe the home, not who should live there. This isn't legal advice.</span>
    </div>
  );
}

/** A button that checks the text, and what it found. */
export function WordingCheckButton({ text, kind }: { text: string; kind: "LISTING" | "MESSAGE" }) {
  const check = useCheckWording(kind);
  return (
    <div className="stack">
      <button type="button" className="button small" disabled={!text.trim() || check.isPending} onClick={() => check.mutate(text)}>
        {check.isPending ? "Checking…" : "Check fair housing wording"}
      </button>
      {check.isError && <ErrorBox error={check.error} />}
      {check.data && <WordingFindings check={check.data} />}
    </div>
  );
}
