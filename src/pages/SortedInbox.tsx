import { useState } from "react";
import { useNavigate } from "react-router";
import { consolePath, useMarkRead } from "../api/inbox";
import { useInboxTriage, type TriageItem, type Urgency } from "../api/batch5";
import { useSendNotice } from "../api/notices";
import { Empty, ErrorBox, Loading } from "../components/ui";
import { dateTime, label } from "../lib/format";

const GROUPS: { urgency: Urgency; title: string; tone: string }[] = [
  { urgency: "NOW", title: "Needs you now", tone: "bad" },
  { urgency: "TODAY", title: "Today", tone: "warn" },
  { urgency: "THIS_WEEK", title: "This week", tone: "" },
  { urgency: "FYI", title: "For your information", tone: "" },
];

/** The inbox sorted by how soon each needs you, with a reply drafted where one is owed. */
export function SortedInbox() {
  const triage = useInboxTriage(true);
  if (triage.isPending) return <Loading what="your inbox, sorted" />;
  if (triage.isError) return <ErrorBox error={triage.error} onRetry={() => void triage.refetch()} />;
  if (triage.data.length === 0) return <Empty>Nothing in the last two weeks.</Empty>;
  return (
    <div className="stack">
      {GROUPS.map((g) => {
        const items = triage.data.filter((i) => i.urgency === g.urgency);
        if (items.length === 0) return null;
        return (
          <section key={g.urgency} className="panel stack" aria-label={g.title}>
            <h2>
              <span className={`badge ${g.tone}`}>{items.length}</span> {g.title}
            </h2>
            {items.map((i) => (
              <Item key={i.notification.id} item={i} />
            ))}
          </section>
        );
      })}
      <p className="muted small">Sorted by the assistant; words like flood, gas or locked out always go to the top.</p>
    </div>
  );
}

function Item({ item }: { item: TriageItem }) {
  const n = item.notification;
  const navigate = useNavigate();
  const markRead = useMarkRead();
  const [reply, setReply] = useState<string>();
  const leaseId = item.replyTo?.startsWith("LEASE:") ? item.replyTo.slice(6) : undefined;
  const path = consolePath(n.link);
  return (
    <div className={`stack ${n.readAt ? "read" : "unread"}`}>
      <div className="row spread">
        <button
          className="link-button"
          onClick={() => {
            if (!n.readAt) markRead.mutate(n.id);
            if (path) navigate(path);
          }}
        >
          <strong>{n.title}</strong>
        </button>
        <span className="muted small">
          {label(item.topic)} · {dateTime(n.sendAt)}
        </span>
      </div>
      {n.body && <span className="muted small">{n.body}</span>}
      {item.why && <span className="small">{item.why}</span>}
      {item.draft && reply === undefined && (
        <div className="row">
          <span className="small">Suggested reply: “{item.draft}”</span>
          {leaseId && (
            <button className="button small" onClick={() => setReply(item.draft)}>
              Reply to the tenants
            </button>
          )}
        </div>
      )}
      {leaseId && reply !== undefined && <Reply leaseId={leaseId} title={`Re: ${n.title}`} text={reply} onDone={() => setReply(undefined)} />}
    </div>
  );
}

function Reply({ leaseId, title, text, onDone }: { leaseId: string; title: string; text: string; onDone: () => void }) {
  const send = useSendNotice({ leaseId });
  const [body, setBody] = useState(text);
  return (
    <div className="stack">
      <textarea aria-label="Reply" rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="row">
        <button className="button primary small" disabled={!body.trim() || send.isPending} onClick={() => send.mutate({ title, body, urgent: false }, { onSuccess: onDone })}>
          Send
        </button>
        <button className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
      {send.error && <ErrorBox error={send.error} />}
    </div>
  );
}
