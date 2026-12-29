import { Fragment, useState } from "react";
import { Link } from "react-router";
import { useMembers } from "../api/edits";
import {
  useAddAdjustment,
  useApproveRun,
  useCancelOwnerPayment,
  useDeleteAdjustment,
  useOwnerOverview,
  useOwnerTerms,
  usePayOwner,
  useRun,
  useRunPreview,
  useRuns,
  useSaveTerms,
  type OwnerBalance,
  type OwnerOverview,
  type OwnerPaymentMethod,
  type OwnerRun,
  type PropertyTerms,
} from "../api/ownerPayouts";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, PageHeader, Stat, StatusBadge } from "../components/ui";
import { date, money, today } from "../lib/format";
import { Downloads } from "./Downloads";
import { PropertyLines } from "./PropertyLines";

const usd = (v: number) => money(v, "USD");

/** Owners by email where the team list has one. */
function useWho() {
  const members = useMembers();
  return (subject: string) => (Array.isArray(members.data) ? members.data.find((m) => m.subject === subject)?.email : undefined) ?? subject;
}

/**
 * Paying property owners: look at everyone's figures up to a day, approve them, then pay each balance. Approving moves no
 * money, and nothing is paid without a click here.
 */
export function OwnerPayoutsPage() {
  const { canManage } = useOrg();
  const overview = useOwnerOverview();
  const o = overview.data;
  const header = <PageHeader title="Owner payouts" subtitle="Rent less repairs and your fee, shared between each property's owners. US dollars." />;
  if (!canManage) {
    return (
      <>
        {header}
        <p className="notice warn">Only managers pay owners.</p>
      </>
    );
  }
  return (
    <>
      {header}
      {overview.isPending && <Loading what="owners" />}
      {overview.isError && <ErrorBox error={overview.error} onRetry={() => void overview.refetch()} />}
      {o && o.owners.length === 0 && (
        <Empty>
          No property has an owner yet. Add owners and their shares on a <Link to="/portfolio">property's page</Link>.
        </Empty>
      )}
      {o && o.owners.length > 0 && (
        <>
          <section className="stats">
            <Stat label="Owed to owners" value={usd(o.owed)} />
            <Stat label="Statements approved to" value={o.lastThrough ? date(o.lastThrough) : "None yet"} />
          </section>
          <NextStatements key={o.lastThrough ?? "first"} overview={o} />
          <Balances overview={o} />
          <Terms />
          <PastStatements />
        </>
      )}
    </>
  );
}

// ---- the next statements ----

function NextStatements({ overview: o }: { overview: OwnerOverview }) {
  const who = useWho();
  const first = !o.lastThrough;
  const [through, setThrough] = useState(o.suggestedThrough ?? "");
  const [startOn, setStartOn] = useState("");
  const [sure, setSure] = useState(false);
  const preview = useRunPreview(through, first && startOn ? startOn : undefined, true);
  const approve = useApproveRun();
  const run = preview.data;
  const paid = run?.owners.filter((x) => x.amount > 0).length ?? 0;
  // Less than the total when part of a property belongs to nobody on record
  const given = run?.owners.reduce((sum, x) => sum + x.amount, 0) ?? 0;
  const change = (set: (v: string) => void) => (v: string) => {
    setSure(false);
    approve.reset();
    set(v);
  };
  return (
    <section className="panel stack" aria-labelledby="next-title">
      <h2 id="next-title">Next statements</h2>
      <div className="toolbar">
        {first && (
          <label className="field">
            <span>Count from</span>
            <input type="date" max={through || today()} value={startOn || run?.from || ""} onChange={(e) => change(setStartOn)(e.target.value)} />
          </label>
        )}
        <label className="field">
          <span>Up to and including</span>
          <input type="date" max={today()} value={through} onChange={(e) => change(setThrough)(e.target.value)} />
        </label>
      </div>
      {first && (
        <p className="muted small">
          Money received or paid before the first day isn't counted. If owners were already paid for a month, start after it: the days
          can't be changed once approved.
        </p>
      )}
      {!through && <Empty>Everything up to today is on statements already.</Empty>}
      {preview.isPending && through && <Loading what="the figures" />}
      {preview.isError && <ErrorBox error={preview.error} />}
      {run && !preview.isError && through && (
        <>
          <RunTable run={run} who={who} />
          <AddedLines overview={o} run={run} />
          {approve.isError && <ErrorBox error={approve.error} />}
          {sure ? (
            <div className="notice warn stack">
              <span>
                Approve {usd(given)} to {paid} {paid === 1 ? "owner" : "owners"}, for {date(run.from)} to {date(run.through)}? Owners are told, and
                these statements can't be changed afterwards. No money moves until you pay them.
              </span>
              <div className="row">
              <button
                className="button small primary"
                disabled={approve.isPending || preview.isFetching}
                onClick={() =>
                  approve.mutate(
                    { through, startOn: first && startOn ? startOn : undefined, expectedTotal: run.total.toFixed(2) },
                    { onSettled: () => setSure(false) },
                  )
                }
              >
                {approve.isPending ? "Approving…" : "Yes, approve"}
              </button>
              <button className="button small" onClick={() => setSure(false)}>
                Not yet
              </button>
              </div>
            </div>
          ) : (
            <div className="row">
              <button className="button primary" disabled={preview.isFetching} onClick={() => setSure(true)}>
                Approve statements
              </button>
              <span className="muted small">
                {date(run.from)} to {date(run.through)}
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function RunTable({ run, who }: { run: OwnerRun; who: (owner: string) => string }) {
  const [open, setOpen] = useState<string>();
  return (
    <table>
      <thead>
        <tr>
          <th>Property</th>
          <th className="num">Collected</th>
          <th className="num">Repairs</th>
          <th className="num">Your fee</th>
          <th className="num">Kept back</th>
          <th className="num">To owners</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {run.properties.map((p) => (
          <Fragment key={p.propertyId}>
            <tr>
              <td>
                {p.address}
                {!!p.billsWaiting && (
                  <div className="muted small">
                    <Link to="/bills">{usd(p.billsWaiting)} in unpaid bills</Link>, not taken off yet
                  </div>
                )}
                {!!p.unassigned && <div className="small owed">{usd(p.unassigned)} belongs to no owner on record</div>}
              </td>
              <td className="num">{usd(p.collected + p.collectedEarlier)}</td>
              <td className="num">{usd(p.repairs + p.repairsEarlier)}</td>
              <td className="num">{usd(p.fee)}</td>
              <td className="num">{usd(p.keptAfter)}</td>
              <td className="num">
                <strong>{usd(p.toOwners)}</strong>
              </td>
              <td className="actions-cell">
                <button className="button small" aria-expanded={open === p.propertyId} onClick={() => setOpen(open === p.propertyId ? undefined : p.propertyId)}>
                  Details
                </button>
              </td>
            </tr>
            {open === p.propertyId && (
              <tr className="subrow">
                <td colSpan={7}>
                  <PropertyLines line={p} who={who} />
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={3}>Total</td>
          <td className="num">{usd(run.fees)}</td>
          <td />
          <td className="num">{usd(run.total)}</td>
          <td />
        </tr>
      </tfoot>
    </table>
  );
}

/** What the app can't see: insurance paid for the owner, or money the owner put in. */
function AddedLines({ overview: o, run }: { overview: OwnerOverview; run: OwnerRun }) {
  const add = useAddAdjustment();
  const remove = useDeleteAdjustment();
  const [adding, setAdding] = useState(false);
  const [property, setProperty] = useState(run.properties[0]?.propertyId ?? "");
  const [kind, setKind] = useState<"off" | "on">("off");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const address = (id: string) => run.properties.find((p) => p.propertyId === id)?.address ?? "Another property";
  return (
    <div className="stack">
      {o.adjustments.length > 0 && (
        <ul className="small">
          {o.adjustments.map((a) => (
            <li key={a.id}>
              {address(a.propertyId)}: {a.note}, {usd(a.amount)}{" "}
              <button className="button small" disabled={remove.isPending} onClick={() => remove.mutate(a.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <ErrorBox error={remove.error} />}
      {!adding && (
        <div>
          <button className="button small" onClick={() => setAdding(true)}>
            Add a line
          </button>
        </div>
      )}
      {adding && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(
              { propertyId: property, amount: (Number(amount) * (kind === "off" ? -1 : 1)).toFixed(2), note: note.trim() },
              {
                onSuccess: () => {
                  setAdding(false);
                  setAmount("");
                  setNote("");
                },
              },
            );
          }}
        >
          <div className="toolbar">
            <label className="field">
              <span>Property</span>
              <select value={property} onChange={(e) => setProperty(e.target.value)}>
                {run.properties.map((p) => (
                  <option key={p.propertyId} value={p.propertyId}>
                    {p.address}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Kind</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as "off" | "on")}>
                <option value="off">You paid something for the owner</option>
                <option value="on">The owner put money in</option>
              </select>
            </label>
            <label className="field">
              <span>Amount ($)</span>
              <input required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <label className="field">
              <span>What for</span>
              <input required maxLength={200} placeholder="Insurance for 2027" value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          <p className="muted small">Owners see this line. If it counts for taxes, add it in Reports, Schedule E, as well.</p>
          {add.isError && <ErrorBox error={add.error} />}
          <div className="row">
            <button className="button small primary" disabled={add.isPending}>
              {add.isPending ? "Adding…" : "Add"}
            </button>
            <button type="button" className="button small" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

// ---- balances ----

const METHODS: Record<OwnerPaymentMethod, string> = {
  PAYOUT: "To their bank account",
  CHECK: "Check",
  BANK_TRANSFER: "Bank transfer",
  CASH: "Cash",
  OTHER: "Another way",
};

function Balances({ overview: o }: { overview: OwnerOverview }) {
  const who = useWho();
  const cancel = useCancelOwnerPayment();
  return (
    <section className="panel stack" aria-labelledby="balances-title">
      <h2 id="balances-title">Owners</h2>
      <table>
        <thead>
          <tr>
            <th>Owner</th>
            <th className="num">Properties</th>
            <th className="num">On its way</th>
            <th className="num">Balance</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {o.owners.map((b) => (
            <OwnerRow key={b.owner} balance={b} name={who(b.owner)} />
          ))}
        </tbody>
      </table>
      {cancel.isError && <ErrorBox error={cancel.error} />}
      {o.payments.length > 0 && (
        <>
          <h3>Payments</h3>
          <table>
            <thead>
              <tr>
                <th>Owner</th>
                <th>How</th>
                <th>Status</th>
                <th className="num">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {o.payments.slice(0, 20).map((p) => (
                <tr key={p.id}>
                  <td>{who(p.owner)}</td>
                  <td>
                    {METHODS[p.method]}
                    {p.reference ? ` ${p.reference}` : ""}
                  </td>
                  <td>
                    <StatusBadge status={p.status} /> <span className="muted small">{p.paidOn ? date(p.paidOn) : ""}</span>
                  </td>
                  <td className="num">{usd(p.amount)}</td>
                  <td className="actions-cell">
                    {p.status === "PAYING" && (
                      <button className="button small" disabled={cancel.isPending} onClick={() => cancel.mutate(p.id)}>
                        Call off
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

function OwnerRow({ balance: b, name }: { balance: OwnerBalance; name: string }) {
  const pay = usePayOwner();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<OwnerPaymentMethod>("PAYOUT");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  const outside = method !== "PAYOUT";
  return (
    <>
      <tr>
        <td>
          {name}
          {!b.payoutAccount && <div className="muted small">Hasn't chosen a bank account for payouts</div>}
        </td>
        <td className="num">{b.properties}</td>
        <td className="num">{b.paying > 0 ? usd(b.paying) : "—"}</td>
        <td className="num">{usd(b.balance)}</td>
        <td className="actions-cell">
          {b.balance > 0 && (
            <button
              className="button small primary"
              aria-label={`Pay ${name}`}
              onClick={() => {
                setAmount(b.balance.toFixed(2));
                pay.reset();
                setOpen(!open);
              }}
            >
              Pay
            </button>
          )}
        </td>
      </tr>
      {open && (
        <tr className="subrow">
          <td colSpan={5}>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                pay.mutate(
                  {
                    owner: b.owner, method, amount: Number(amount).toFixed(2),
                    ...(outside ? { reference: reference.trim() || undefined, paidOn } : {}),
                  },
                  { onSuccess: () => setOpen(false) },
                );
              }}
            >
              <div className="toolbar">
                <label className="field">
                  <span>How</span>
                  <select value={method} onChange={(e) => setMethod(e.target.value as OwnerPaymentMethod)}>
                    {(Object.keys(METHODS) as OwnerPaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {METHODS[m]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Amount ($)</span>
                  <input required type="number" min="0.01" max={b.balance} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </label>
                {outside && (
                  <>
                    <label className="field">
                      <span>Check number or reference</span>
                      <input maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
                    </label>
                    <label className="field">
                      <span>Paid on</span>
                      <input required type="date" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
                    </label>
                  </>
                )}
              </div>
              <p className="muted small">
                {outside
                  ? "You've paid it already: this only records it."
                  : b.payoutAccount
                    ? "The money goes to the bank account they chose."
                    : "It waits until they choose a bank account. They get a message now."}
              </p>
              {pay.isError && <ErrorBox error={pay.error} />}
              <div className="row">
                <button className="button small primary" disabled={pay.isPending}>
                  {pay.isPending ? "Working…" : outside ? "Record the payment" : `Pay ${usd(Number(amount) || 0)}`}
                </button>
                <button type="button" className="button small" onClick={() => setOpen(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}

// ---- fees and reserves ----

function Terms() {
  const terms = useOwnerTerms();
  const [editing, setEditing] = useState<string>();
  if (!Array.isArray(terms.data) || terms.data.length === 0) return terms.isError ? <ErrorBox error={terms.error} /> : null;
  return (
    <section className="panel stack" aria-labelledby="terms-title">
      <h2 id="terms-title">Fees and reserves</h2>
      <p className="muted small">
        Your fee is taken from what tenants pay, deposits left out. The reserve is money you hold back at each property for repairs; owners get
        what is above it.
      </p>
      <table>
        <thead>
          <tr>
            <th>Property</th>
            <th className="num">Fee</th>
            <th className="num">Each month</th>
            <th className="num">Reserve</th>
            <th className="num">Held now</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {terms.data.map((t) => (
            <Fragment key={t.propertyId}>
              <tr>
                <td>
                  {t.address}
                  {t.ownedPercent < 100 && <div className="small owed">Owners on record have {t.ownedPercent}% together</div>}
                </td>
                <td className="num">{t.feePercent}%</td>
                <td className="num">{usd(t.feeMonthly)}</td>
                <td className="num">{usd(t.reserve)}</td>
                <td className="num">{usd(t.kept)}</td>
                <td className="actions-cell">
                  <button className="button small" onClick={() => setEditing(editing === t.propertyId ? undefined : t.propertyId)}>
                    Change
                  </button>
                </td>
              </tr>
              {editing === t.propertyId && (
                <tr className="subrow">
                  <td colSpan={6}>
                    <TermsForm terms={t} all={terms.data!} onDone={() => setEditing(undefined)} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function TermsForm({ terms: t, all, onDone }: { terms: PropertyTerms; all: PropertyTerms[]; onDone: () => void }) {
  const save = useSaveTerms();
  const [percent, setPercent] = useState(String(t.feePercent));
  const [monthly, setMonthly] = useState(String(t.feeMonthly));
  const [reserve, setReserve] = useState(String(t.reserve));
  const [every, setEvery] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          {
            propertyIds: every ? all.map((x) => x.propertyId) : [t.propertyId],
            feePercent: Number(percent).toFixed(2), feeMonthly: Number(monthly).toFixed(2), reserve: Number(reserve).toFixed(2),
          },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="toolbar">
        <label className="field">
          <span>Fee (% of rent)</span>
          <input required type="number" min="0" max="50" step="0.01" value={percent} onChange={(e) => setPercent(e.target.value)} />
        </label>
        <label className="field">
          <span>Fixed fee each month ($)</span>
          <input required type="number" min="0" step="0.01" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </label>
        <label className="field">
          <span>Reserve ($)</span>
          <input required type="number" min="0" step="0.01" value={reserve} onChange={(e) => setReserve(e.target.value)} />
        </label>
      </div>
      {all.length > 1 && (
        <label>
          <input type="checkbox" checked={every} onChange={(e) => setEvery(e.target.checked)} /> The same for all {all.length} properties
        </label>
      )}
      <p className="muted small">Counts from the next statements. Approved ones stay as they are.</p>
      {save.isError && <ErrorBox error={save.error} />}
      <div className="row">
        <button className="button small primary" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---- approved statements ----

function PastStatements() {
  const who = useWho();
  const runs = useRuns();
  const [open, setOpen] = useState<string>();
  const run = useRun(open);
  if (!Array.isArray(runs.data) || runs.data.length === 0) return null;
  return (
    <section className="panel stack" aria-labelledby="past-title">
      <h2 id="past-title">Approved statements</h2>
      <table>
        <thead>
          <tr>
            <th>Days</th>
            <th className="num">Your fees</th>
            <th className="num">To owners</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {runs.data.map((r) => (
            <Fragment key={r.id}>
              <tr>
                <td>
                  {date(r.from)} to {date(r.through)}
                </td>
                <td className="num">{usd(r.fees)}</td>
                <td className="num">{usd(r.total)}</td>
                <td className="actions-cell">
                  <button className="button small" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? undefined : r.id)}>
                    Open
                  </button>
                </td>
              </tr>
              {open === r.id && (
                <tr className="subrow">
                  <td colSpan={4}>
                    {run.isPending && <Loading what="the statements" />}
                    {run.isError && <ErrorBox error={run.error} />}
                    {run.data && (
                      <div className="stack">
                        <RunTable run={run.data} who={who} />
                        {run.data.owners.map((x) => (
                          <div key={x.owner} className="row spread">
                            <span>
                              {who(x.owner)}: {usd(x.amount)}
                            </span>
                            <Downloads path="owner-payout-statement" query={{ runId: r.id, owner: x.owner }} />
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  );
}
