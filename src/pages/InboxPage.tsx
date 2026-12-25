import { useState } from "react";
import { useNavigate } from "react-router";
import { useOrg } from "../org/OrgProvider";
import { NotificationSettingsPanel } from "./NotificationSettingsPanel";
import { SortedInbox } from "./SortedInbox";
import { Translatable } from "../components/Translatable";
import { consolePath, useInbox, useMarkRead, useUnread, type InboxMessage } from "../api/inbox";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { dateTime } from "../lib/format";

/** Everything the platform told the signed-in person here, newest first. */
export function InboxPage() {
  const inbox = useInbox();
  const unread = useUnread();
  const markRead = useMarkRead();
  const navigate = useNavigate();
  const { isStaff } = useOrg();
  const [sorted, setSorted] = useState(false);
  const [settings, setSettings] = useState(false);

  function open(message: InboxMessage) {
    if (!message.readAt) markRead.mutate(message.id);
    const path = consolePath(message.link);
    if (path) navigate(path);
  }

  return (
    <>
      <PageHeader
        title="Inbox"
        subtitle={unread.data ? `${unread.data} unread` : "All read"}
        actions={
          <>
            <button className="button" aria-expanded={settings} onClick={() => setSettings(!settings)}>
              Settings
            </button>{" "}
            {isStaff && (
              <button className="button" onClick={() => setSorted(!sorted)}>
                {sorted ? "Newest first" : "Sorted by urgency"}
              </button>
            )}{" "}
            {unread.data ? (
            <button className="button" onClick={() => markRead.mutate(undefined)} disabled={markRead.isPending}>
              Mark all read
            </button>
            ) : null}
          </>
        }
      />
      {settings && <NotificationSettingsPanel />}
      {isStaff && sorted ? (
        <SortedInbox />
      ) : inbox.isPending ? (
        <Loading what="messages" />
      ) : inbox.isError ? (
        <ErrorBox error={inbox.error} onRetry={() => void inbox.refetch()} />
      ) : inbox.data.length === 0 ? (
        <Empty>Nothing yet. Emergencies, payments and repair updates show here.</Empty>
      ) : (
        <ul className="inbox">
          {inbox.data.map((message) => {
            const path = consolePath(message.link);
            return (
              <li key={message.id} className={message.readAt ? "read" : "unread"}>
                <button className="inbox-item" onClick={() => open(message)} aria-label={message.title}>
                  <span className="dot" aria-hidden />
                  <span className="inbox-text">
                    <strong>
                      {message.messageClass === "EMERGENCY" && <span className="badge bad">Emergency</span>}{" "}
                      {message.title}
                    </strong>
                    {message.body && <span className="muted">{message.body}</span>}
                  </span>
                  <span className="muted when">
                    {dateTime(message.sendAt)}
                    {path ? " ›" : ""}
                  </span>
                </button>
                {message.body && (
                  <div className="inbox-translate">
                    <Translatable text={`${message.title}\n${message.body}`} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
