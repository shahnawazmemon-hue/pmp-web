import { useState } from "react";
import { useNoticeDraft, type NoticeAsk, type NoticeKind } from "../api/batch4";
import { useSendNotice } from "../api/notices";
import { ErrorBox } from "../components/ui";

const KINDS: { value: NoticeKind; label: string }[] = [
  { value: "RENEWAL_OFFER", label: "Renewal offer" },
  { value: "NON_RENEWAL", label: "Non-renewal" },
  { value: "RENT_INCREASE", label: "Rent change" },
  { value: "ENTRY", label: "Entry to the home" },
];

/** A notice drafted for this lease, with what to check before it goes; staff edit it and send it to the tenants. */
export function NoticeDrafter({ leaseId, start = "RENEWAL_OFFER", onSent }: { leaseId: string; start?: NoticeKind; onSent?: () => void }) {
  const draft = useNoticeDraft(leaseId);
  const send = useSendNotice({ leaseId });
  const [ask, setAsk] = useState<NoticeAsk>({ kind: start });
  const [text, setText] = useState<{ title: string; body: string }>();
  const set = (p: Partial<NoticeAsk>) => setAsk((a) => ({ ...a, ...p }));
  const clean = (a: NoticeAsk): NoticeAsk =>
    Object.fromEntries(Object.entries(a).filter(([, v]) => v !== "" && v != null)) as unknown as NoticeAsk;

  return (
    <div className="stack">
      <div className="row wrap">
        <label>
          Notice
          <select value={ask.kind} onChange={(e) => set({ kind: e.target.value as NoticeKind })}>
            {KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        {(ask.kind === "RENEWAL_OFFER" || ask.kind === "RENT_INCREASE") && (
          <>
            <label>
              New rent
              <input inputMode="decimal" value={ask.newRent ?? ""} onChange={(e) => set({ newRent: e.target.value })} />
            </label>
            <label>
              From
              <input type="date" value={ask.effectiveOn ?? ""} onChange={(e) => set({ effectiveOn: e.target.value })} />
            </label>
          </>
        )}
        {ask.kind === "ENTRY" && (
          <>
            <label>
              Day
              <input type="date" value={ask.entryOn ?? ""} onChange={(e) => set({ entryOn: e.target.value })} />
            </label>
            <label>
              Time
              <input placeholder="between 9 and noon" value={ask.entryWindow ?? ""} onChange={(e) => set({ entryWindow: e.target.value })} />
            </label>
            <label>
              Why
              <input placeholder="the yearly smoke alarm check" value={ask.reason ?? ""} onChange={(e) => set({ reason: e.target.value })} />
            </label>
          </>
        )}
        <button
          className="button small"
          disabled={draft.isPending || (ask.kind === "ENTRY" && !ask.entryOn)}
          onClick={() => draft.mutate(clean(ask), { onSuccess: (d) => setText({ title: d.title, body: d.body }) })}
        >
          {draft.isPending ? "Drafting…" : "Draft it"}
        </button>
      </div>
      {draft.error && <ErrorBox error={draft.error} />}
      {draft.data && draft.data.checks.length > 0 && (
        <div className="notice warn small">
          <strong>Check before sending</strong>
          <ul>
            {draft.data.checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
      {text && (
        <div className="stack">
          <label>
            Title
            <input value={text.title} onChange={(e) => setText({ ...text, title: e.target.value })} />
          </label>
          <label>
            Message
            <textarea rows={8} value={text.body} onChange={(e) => setText({ ...text, body: e.target.value })} />
          </label>
          <div className="row">
            <button
              className="button primary small"
              disabled={send.isPending || !text.title.trim() || !text.body.trim()}
              onClick={() =>
                send.mutate({ ...text, urgent: false }, {
                  onSuccess: () => {
                    setText(undefined);
                    onSent?.();
                  },
                })
              }
            >
              Send to the tenants
            </button>
            <button className="button small" onClick={() => setText(undefined)}>
              Discard
            </button>
          </div>
          <p className="muted small">Sent in the app and by email. Where the law asks for a notice on paper, send that too.</p>
          {send.error && <ErrorBox error={send.error} />}
        </div>
      )}
      {send.isSuccess && <p className="small">Sent.</p>}
    </div>
  );
}
