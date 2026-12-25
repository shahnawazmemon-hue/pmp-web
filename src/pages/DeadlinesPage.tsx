import { useState } from "react";
import { Link } from "react-router";
import {
  useAddDeadline,
  useDeadlineDone,
  useDeadlines,
  useDeadlineSettings,
  useSaveDeadlineSettings,
  type Deadline,
  type DeadlineSettings,
} from "../api/batch4";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { date, today } from "../lib/format";
import { NoticeDrafter } from "./NoticeDrafter";

const LABEL: Record<Deadline["kind"], string> = {
  RENEWAL_DECISION: "Renewal notice",
  LEASE_END: "Lease ends",
  MOVE_OUT: "Move-out",
  DEPOSIT_STATEMENT: "Deposit statement",
  CUSTOM: "Deadline",
};

/** Notices and deadlines coming up, from the leases and the organization's notice periods, plus its own. */
export function DeadlinesPage() {
  const { canManage } = useOrg();
  const [days, setDays] = useState(60);
  const list = useDeadlines(days);
  const now = today();
  return (
    <>
      <PageHeader
        title="Deadlines"
        subtitle="Renewal notices, move-outs and deposit statements, with reminders before each."
        actions={
          <select aria-label="How far ahead" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[30, 60, 90, 180].map((d) => (
              <option key={d} value={d}>
                Next {d} days
              </option>
            ))}
          </select>
        }
      />
      {list.isLoading && <Loading />}
      {list.error && <ErrorBox error={list.error} />}
      {list.data && list.data.length === 0 && <Empty>Nothing due in the next {days} days.</Empty>}
      {list.data && list.data.length > 0 && (
        <div className="stack">
          {list.data.map((d) => (
            <Item key={`${d.kind}-${d.leaseId ?? d.customId}-${d.due}`} d={d} overdue={d.due < now} canManage={canManage} />
          ))}
        </div>
      )}
      <AddDeadline />
      <Settings canManage={canManage} />
    </>
  );
}

function Item({ d, overdue, canManage }: { d: Deadline; overdue: boolean; canManage: boolean }) {
  const [drafting, setDrafting] = useState(false);
  const done = useDeadlineDone();
  return (
    <section className="panel stack" aria-label={d.title}>
      <div className="row spread">
        <div>
          <span className="badge">{LABEL[d.kind]}</span> <strong>{d.title}</strong>
          {d.detail && <div className="muted small">{d.detail}</div>}
        </div>
        <span className={`badge ${overdue ? "bad" : ""}`}>{overdue ? `Overdue: ${date(d.due)}` : date(d.due)}</span>
      </div>
      <div className="row">
        {d.leaseId && (
          <Link className="button small" to={`/leases/${d.leaseId}`}>
            Open the lease
          </Link>
        )}
        {d.action === "DRAFT_RENEWAL" && canManage && d.leaseId && !drafting && (
          <button className="button small" onClick={() => setDrafting(true)}>
            Draft a notice
          </button>
        )}
        {d.customId && (
          <button className="button small" disabled={done.isPending} onClick={() => done.mutate(d.customId!)}>
            Done
          </button>
        )}
      </div>
      {drafting && d.leaseId && <NoticeDrafter leaseId={d.leaseId} onSent={() => setDrafting(false)} />}
    </section>
  );
}

function AddDeadline() {
  const add = useAddDeadline();
  const [title, setTitle] = useState("");
  const [dueOn, setDueOn] = useState("");
  return (
    <section className="panel stack" aria-labelledby="add-deadline">
      <h2 id="add-deadline">Add a deadline</h2>
      <div className="row wrap">
        <input aria-label="What" placeholder="Boiler certificate renewal" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input aria-label="Due" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
        <button
          className="button small"
          disabled={!title.trim() || !dueOn || add.isPending}
          onClick={() => add.mutate({ title: title.trim(), dueOn }, { onSuccess: () => (setTitle(""), setDueOn("")) })}
        >
          Add
        </button>
      </div>
      {add.error && <ErrorBox error={add.error} />}
    </section>
  );
}

function Settings({ canManage }: { canManage: boolean }) {
  const s = useDeadlineSettings();
  const save = useSaveDeadlineSettings();
  const [v, setV] = useState<DeadlineSettings>();
  const cur = v ?? s.data;
  if (!cur) return null;
  const field = (k: keyof DeadlineSettings, label: string) => (
    <label>
      {label}
      <input
        inputMode="numeric"
        disabled={!canManage}
        value={cur[k]}
        onChange={(e) => setV({ ...cur, [k]: Number(e.target.value.replace(/\D/g, "")) })}
      />
    </label>
  );
  return (
    <section className="panel stack" aria-labelledby="notice-periods">
      <h2 id="notice-periods">Your notice periods</h2>
      <p className="muted small">
        These differ by state and city, and by lease. The defaults are common values, not the law: set the ones that apply to
        your homes.
      </p>
      <div className="grid two">
        {field("renewalNoticeDays", "Renewal or non-renewal notice (days before the lease ends)")}
        {field("depositReturnDays", "Deposit statement (days after move-out)")}
        {field("entryNoticeHours", "Notice of entry (hours)")}
      </div>
      {canManage && v && (
        <button className="button primary small" disabled={save.isPending} onClick={() => save.mutate(v, { onSuccess: () => setV(undefined) })}>
          Save
        </button>
      )}
      {save.error && <ErrorBox error={save.error} />}
    </section>
  );
}
