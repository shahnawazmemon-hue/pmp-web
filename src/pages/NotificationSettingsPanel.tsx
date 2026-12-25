import { useState } from "react";
import { useAuth } from "react-oidc-context";
import { useNotificationSettings, useSaveNotificationSettings, type NotificationSettings } from "../api/leaseLife";
import { useOrg } from "../org/OrgProvider";
import { ErrorBox, Loading } from "../components/ui";

const KINDS = [
  { value: "REMINDER", text: "Reminders" },
  { value: "CONVERSATION", text: "Messages about repairs and visits" },
  { value: "PRODUCT", text: "News about the product" },
];
/** "22:00:00" from the API is "22:00" in a time field. */
const hm = (t: string | null | undefined) => t?.slice(0, 5) ?? "";

/** Where this person's messages go, quiet hours, what to leave out, and for staff whether they are on call. */
export function NotificationSettingsPanel() {
  const saved = useNotificationSettings();
  const email = useAuth()?.user?.profile?.email;
  if (saved.isPending) return <Loading what="your settings" />;
  if (saved.isError) return <ErrorBox error={saved.error} />;
  const start: NotificationSettings = saved.data ?? {
    email, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", muted: [], pushEnabled: true, onCall: false,
  };
  return <Editor start={start} />;
}

function Editor({ start }: { start: NotificationSettings }) {
  const { isStaff } = useOrg();
  const save = useSaveNotificationSettings();
  const [s, setS] = useState({ ...start, email: start.email ?? "", quietStart: hm(start.quietStart), quietEnd: hm(start.quietEnd) });
  const [quiet, setQuiet] = useState(!!start.quietStart);
  const set = (change: Partial<typeof s>) => {
    save.reset();
    setS((old) => ({ ...old, ...change }));
  };
  return (
    <section className="panel stack" aria-labelledby="notify-title">
      <h2 id="notify-title">What reaches me</h2>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({
            ...s,
            email: s.email.trim() || null,
            quietStart: quiet ? s.quietStart || "22:00" : null,
            quietEnd: quiet ? s.quietEnd || "07:00" : null,
            onCall: isStaff && s.onCall,
          });
        }}
      >
        <label className="field">
          <span>Email (empty: no emails, only this inbox and the iPhone app)</span>
          <input type="email" maxLength={200} value={s.email} onChange={(e) => set({ email: e.target.value })} />
        </label>
        <label>
          <input type="checkbox" checked={s.pushEnabled} onChange={(e) => set({ pushEnabled: e.target.checked })} /> Notify my iPhone
        </label>
        <label>
          <input
            type="checkbox"
            checked={quiet}
            onChange={(e) => {
              setQuiet(e.target.checked);
              if (e.target.checked && !s.quietStart) set({ quietStart: "22:00", quietEnd: "07:00" });
            }}
          />{" "}
          Quiet hours
        </label>
        {quiet && (
          <div className="row">
            <input type="time" aria-label="Quiet from" required value={s.quietStart} onChange={(e) => set({ quietStart: e.target.value })} /> to{" "}
            <input type="time" aria-label="Quiet until" required value={s.quietEnd} onChange={(e) => set({ quietEnd: e.target.value })} />
            <span className="muted small">{s.timeZone}. Emergencies and legal notices still come through.</span>
          </div>
        )}
        <fieldset className="stack">
          <legend>Send me</legend>
          {KINDS.map((k) => (
            <label key={k.value}>
              <input
                type="checkbox"
                checked={!s.muted.includes(k.value)}
                onChange={(e) => set({ muted: e.target.checked ? s.muted.filter((m) => m !== k.value) : [...s.muted, k.value] })}
              />{" "}
              {k.text}
            </label>
          ))}
          <span className="muted small">Everything still lands in this inbox. Payments, leases, legal notices and emergencies are always sent.</span>
        </fieldset>
        {isStaff && (
          <label>
            <input type="checkbox" checked={s.onCall} onChange={(e) => set({ onCall: e.target.checked })} /> I'm on call: send me emergencies
            and repairs waiting for approval
            <span className="muted small"> With nobody on call, every manager gets them.</span>
          </label>
        )}
        <div className="row">
          <button className="button small primary" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
          {save.isSuccess && <span role="status">Saved.</span>}
        </div>
        {save.isError && <ErrorBox error={save.error} />}
      </form>
    </section>
  );
}
