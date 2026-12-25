import { useState } from "react";
import { useAssistant } from "../api/assistant";
import { useDraftMessage, useNotices, useSendNotice, type NoticeTarget } from "../api/notices";
import { WordingCheckButton } from "../components/WordingCheck";
import { Translatable } from "../components/Translatable";
import { Empty, ErrorBox } from "../components/ui";
import { dateTime } from "../lib/format";

/**
 * Writing to tenants: one lease's, or everyone living at a property. The assistant can draft from a few
 * words; nothing goes out until someone presses Send.
 */
export function NoticesPanel({ target, canSend }: { target: NoticeTarget; canSend: boolean }) {
  const toAll = "propertyId" in target;
  const notices = useNotices(target);
  const send = useSendNotice(target);
  const assistant = useAssistant();
  const draft = useDraftMessage(target);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [brief, setBrief] = useState("");
  const [open, setOpen] = useState(false);

  const reset = () => {
    setTitle("");
    setBody("");
    setUrgent(false);
    setBrief("");
    draft.reset();
    setOpen(false);
  };

  return (
    <section className="panel stack" aria-labelledby="notices-title">
      <div className="row">
        <h2 id="notices-title">{toAll ? "Messages to residents" : "Messages to tenants"}</h2>
        {canSend && !open && (
          <button className="button small" onClick={() => setOpen(true)}>
            {toAll ? "Message everyone here" : "Message the tenants"}
          </button>
        )}
      </div>

      {open && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim() && body.trim()) send.mutate({ title: title.trim(), body: body.trim(), urgent }, { onSuccess: reset });
          }}
        >
          {assistant.data?.enabled && (
            <div className="panel stack assist">
              <div className="row">
                <input
                  aria-label="What to say"
                  placeholder="In a few words: water off Tuesday 9–12 for a pipe repair"
                  maxLength={500}
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                />
                <button
                  type="button"
                  className="button small"
                  disabled={draft.isPending || (!brief.trim() && !body.trim())}
                  onClick={() =>
                    draft.mutate(
                      { brief, current: body },
                      {
                        onSuccess: (d) => {
                          if (d.title) setTitle(d.title);
                          setBody(d.body);
                        },
                      },
                    )
                  }
                >
                  {draft.isPending ? "Writing…" : body.trim() ? "Improve with the assistant" : "Draft with the assistant"}
                </button>
              </div>
              {draft.isError && <ErrorBox error={draft.error} />}
              {draft.data && draft.data.notes.length > 0 && (
                <ul className="owed small" role="status">
                  {draft.data.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <label className="stack">
            Title
            <input required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="stack">
            Message
            <textarea required rows={6} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          {/\[[^\]]+\]/.test(body) && <p className="owed small">The message still has a [placeholder] to fill in.</p>}
          <WordingCheckButton text={`${title}\n${body}`} kind="MESSAGE" />
          <label className="field-inline">
            <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} /> Urgent: send now,
            even at night (emergencies only)
          </label>
          {send.isError && <ErrorBox error={send.error} />}
          <div className="row">
            <button className="button primary" disabled={send.isPending || !title.trim() || !body.trim()}>
              {send.isPending ? "Sending…" : toAll ? "Send to everyone here" : "Send to the tenants"}
            </button>
            <button type="button" className="button" onClick={reset}>
              Cancel
            </button>
          </div>
          <p className="muted small">
            They get it in the app, and by email and push as their settings allow. Guarantors are not included.
          </p>
        </form>
      )}

      {send.isSuccess && !open && (
        <p className="small" role="status">
          Sent to {send.data.recipients} {send.data.recipients === 1 ? "person" : "people"}.
        </p>
      )}
      {notices.isError && <ErrorBox error={notices.error} />}
      {notices.data?.length === 0 && <Empty>Nothing sent yet.</Empty>}
      {notices.data && notices.data.length > 0 && (
        <ol className="notices">
          {notices.data.map((n) => (
            <li key={n.id}>
              <details>
                <summary>
                  <strong>{n.title}</strong>
                  {n.urgent && <span className="badge bad">Urgent</span>}{" "}
                  <span className="muted small">
                    {dateTime(n.createdAt)} · {toAll && n.leaseId ? "one home" : `${n.recipients} ${n.recipients === 1 ? "person" : "people"}`}
                  </span>
                </summary>
                <p className="pre">{n.body}</p>
                <Translatable text={n.body} />
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
