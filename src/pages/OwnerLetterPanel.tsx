import { useState } from "react";
import { useAssistant, useDraftOwnerLetter, useOwners, useSendOwnerLetter } from "../api/assistant";
import { useMembers } from "../api/edits";
import { ErrorBox } from "../components/ui";

/** Last month, as YYYY-MM: the month a letter usually covers. */
function lastMonth(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * A monthly letter to an owner: the assistant writes up the month's figures for their properties,
 * the manager reads and edits it against the facts, then sends it. Nothing goes out before that.
 */
export function OwnerLetterPanel({ currency }: { currency: string }) {
  const assistant = useAssistant();
  const enabled = !!assistant.data?.enabled;
  const owners = useOwners(enabled);
  const members = useMembers();
  const draft = useDraftOwnerLetter();
  const send = useSendOwnerLetter();
  const [owner, setOwner] = useState("");
  const [month, setMonth] = useState(lastMonth());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  if (!enabled) return null;

  const name = (subject: string) => members.data?.find((m) => m.subject === subject)?.email ?? subject;
  const chosen = owner || owners.data?.[0]?.subject || "";

  return (
    <section className="panel stack" aria-labelledby="letter-title">
      <h2 id="letter-title">Monthly letter to an owner</h2>
      {owners.isError && <ErrorBox error={owners.error} />}
      {owners.data?.length === 0 && <p className="muted">No owners are recorded yet. Add them on a property's page.</p>}
      {owners.data && owners.data.length > 0 && (
        <>
          <div className="toolbar">
            <label className="field">
              <span>Owner</span>
              <select value={chosen} onChange={(e) => setOwner(e.target.value)}>
                {owners.data.map((o) => (
                  <option key={o.subject} value={o.subject}>
                    {name(o.subject)} ({o.properties.length} {o.properties.length === 1 ? "property" : "properties"})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Month</span>
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </label>
            <button
              className="button"
              disabled={draft.isPending || !chosen || !month}
              onClick={() =>
                draft.mutate(
                  { owner: chosen, month, currency },
                  {
                    onSuccess: (l) => {
                      setTitle(l.title);
                      setBody(l.body);
                      send.reset();
                    },
                  },
                )
              }
            >
              {draft.isPending ? "Writing…" : "Draft the letter"}
            </button>
          </div>
          {draft.isError && <ErrorBox error={draft.error} />}
          {draft.data && (
            <div className="letter">
              <div className="stack">
                <label className="stack">
                  Subject
                  <input value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label className="stack">
                  Letter
                  <textarea rows={12} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />
                </label>
                <p className="muted small">Sign it with your name, and check every figure against the facts.</p>
                {send.isError && <ErrorBox error={send.error} />}
                <div className="row">
                  <button
                    className="button primary"
                    disabled={send.isPending || send.isSuccess || !title.trim() || !body.trim()}
                    onClick={() => send.mutate({ owner: draft.data.owner, month: draft.data.month, title, body })}
                  >
                    {send.isSuccess ? "Sent" : send.isPending ? "Sending…" : `Send to ${name(draft.data.owner)}`}
                  </button>
                  {send.isSuccess && <span className="small" role="status">In their inbox, and by email if they allow it.</span>}
                </div>
              </div>
              <aside className="stack small">
                <strong>Written from</strong>
                <ul>
                  {draft.data.facts.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </aside>
            </div>
          )}
        </>
      )}
    </section>
  );
}
