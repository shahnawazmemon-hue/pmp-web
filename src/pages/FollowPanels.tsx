import { useState } from "react";
import { Translatable } from "../components/Translatable";
import { useJobMessages, useSendMessage, useTimeline, useTracking } from "../api/tracking";
import { useAssistant } from "../api/assistant";
import { useDraftMessage } from "../api/notices";
import type { WorkOrder } from "../api/types";
import { ErrorBox } from "../components/ui";
import { dateTime } from "../lib/format";
import "./follow.css";

/** The visit time, the vendor on the way (how far, about how long), and when they arrived. */
export function VisitPanel({ job }: { job: WorkOrder }) {
  const tracking = useTracking(job.id);
  const t = tracking.data;
  if (!t) return null;
  const onTheWay = t.status === "ACCEPTED" && t.onTheWayAt;
  return (
    <section className="panel follow" aria-labelledby="visit-title">
      <h2 id="visit-title">Visit</h2>
      <dl className="facts">
        <dt>Booked for</dt>
        <dd>{t.visitStartsAt ? `${dateTime(t.visitStartsAt)} – ${dateTime(t.visitEndsAt)}` : "Not chosen yet"}</dd>
        {onTheWay && (
          <>
            <dt>On the way</dt>
            <dd>
              {t.etaMinutes == null ? "Set off" : t.etaByRoad ? `${t.etaMinutes} min by road` : `About ${t.etaMinutes} min away`}
              {t.distanceKm != null && <span className="muted"> · {t.distanceKm.toFixed(1)} km</span>}
              {t.positionAt && <div className="muted small">Updated {dateTime(t.positionAt)}</div>}
            </dd>
          </>
        )}
        {t.arrivedAt && (
          <>
            <dt>Arrived</dt>
            <dd>{dateTime(t.arrivedAt)}</dd>
          </>
        )}
      </dl>
      {onTheWay && t.latitude != null && t.longitude != null && (
        <a className="small" target="_blank" rel="noreferrer"
          href={`https://www.openstreetmap.org/directions?route=${t.latitude}%2C${t.longitude}%3B${t.propertyLatitude}%2C${t.propertyLongitude}`}>
          See on a map
        </a>
      )}
    </section>
  );
}

const WHO: Record<string, string> = { REPORTER: "Tenant", VENDOR: "Vendor", STAFF: "Staff" };

/** The conversation about the job: tenant, staff and vendor. */
/** {@code canDraft}: the assistant may write a reply for this person to check (managers). */
export function MessagesPanel({ job, canDraft = false }: { job: WorkOrder; canDraft?: boolean }) {
  const messages = useJobMessages(job.id);
  const send = useSendMessage(job.id);
  const [draft, setDraft] = useState("");
  const assistant = useAssistant();
  const write = useDraftMessage({ workOrderId: job.id });
  return (
    <section className="panel follow" aria-labelledby="messages-title">
      <h2 id="messages-title">Messages</h2>
      {messages.isError && <ErrorBox error={messages.error} />}
      <ol className="chat">
        {messages.data?.length === 0 && <li className="muted">No messages yet. The tenant and the vendor see what you write.</li>}
        {messages.data?.map((m) => (
          <li key={m.id} className={m.role === "STAFF" ? "mine" : ""}>
            <span className="who">{WHO[m.role]}</span>
            <p>{m.body}</p>
            <Translatable text={m.body} />
            <time className="muted small">{dateTime(m.createdAt)}</time>
          </li>
        ))}
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const body = draft.trim();
          if (body) send.mutate(body, { onSuccess: () => setDraft("") });
        }}
      >
        <label className="field">
          <span className="sr-only">Message</span>
          <textarea rows={2} maxLength={2000} placeholder="Write to the tenant and the vendor" value={draft}
            onChange={(e) => setDraft(e.target.value)} />
        </label>
        {send.isError && <ErrorBox error={send.error} />}
        {write.isError && <ErrorBox error={write.error} />}
        {write.data && write.data.notes.length > 0 && <p className="owed small">{write.data.notes.join(" ")}</p>}
        <div className="row">
          <button className="button primary" type="submit" disabled={send.isPending || !draft.trim()}>
            {send.isPending ? "Sending…" : "Send"}
          </button>
          {canDraft && assistant.data?.enabled && (
            <button
              type="button"
              className="button"
              disabled={write.isPending}
              title="The assistant writes a reply from the request and the conversation; you check it and send"
              onClick={() => write.mutate({ brief: "", current: draft }, { onSuccess: (d) => setDraft(d.body) })}
            >
              {write.isPending ? "Writing…" : draft.trim() ? "Improve with the assistant" : "Draft a reply"}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

/** What has happened to the request, oldest first. */
export function TimelinePanel({ requestId }: { requestId: string }) {
  const timeline = useTimeline(requestId);
  if (!timeline.data || timeline.data.length === 0) return null;
  return (
    <section className="panel follow" aria-labelledby="timeline-title">
      <h2 id="timeline-title">Timeline</h2>
      <ol className="timeline">
        {timeline.data.map((e, i) => (
          <li key={i} className={`kind-${e.kind.toLowerCase()}`}>
            <span>{e.text}</span>
            <time className="muted small">{dateTime(e.at)}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}
