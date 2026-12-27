import { Fragment, useState } from "react";
import { Link } from "react-router";
import { useMembers, useProperties } from "../api/edits";
import { useOwners1099, useSaveOwnerTax, type Owner1099 } from "../api/ownerPayouts";
import { useVendors } from "../api/queries";
import {
  EXPENSE_LINES,
  useDeleteExpense,
  useExpenses,
  useSaveExpense,
  useSaveVendorTax,
  useScheduleE,
  useVendors1099,
  type Classification,
  type Expense,
  type ExpenseLine,
  type ExpenseMethod,
  type PropertyForm,
  type Vendor1099,
  type VendorTaxInput,
} from "../api/taxes";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, Stat } from "../components/ui";
import { date, money, today } from "../lib/format";
import { Downloads } from "./Downloads";

/** Until the end of April people are working on last year's taxes. */
export function defaultTaxYear(now: Date = new Date()): number {
  return now.getMonth() < 4 ? now.getFullYear() - 1 : now.getFullYear();
}

function YearField({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  const now = new Date().getFullYear();
  return (
    <label className="field">
      <span>Tax year</span>
      <select value={year} onChange={(e) => onChange(Number(e.target.value))}>
        {[now, now - 1, now - 2, now - 3].map((y) => (
          <option key={y}>{y}</option>
        ))}
      </select>
    </label>
  );
}

// ---- Schedule E ----

/** What goes on Schedule E for each rental: staff see every property, an owner their share. */
export function ScheduleEReport() {
  const { isStaff, canManage } = useOrg();
  const [year, setYear] = useState(() => defaultTaxYear());
  const form = useScheduleE(year);
  const [adding, setAdding] = useState<{ propertyId?: string; line?: ExpenseLine } | null>(null);
  const f = form.data;
  return (
    <>
      <section className="panel">
        <div className="toolbar">
          <YearField year={year} onChange={setYear} />
          <Downloads path="schedule-e" query={{ year: String(year) }} />
        </div>
        <p className="muted small">
          To help you or your accountant fill in Schedule E. It isn't a filed form, and it isn't tax advice.
        </p>
        {form.isPending && <Loading />}
        {form.isError && <ErrorBox error={form.error} />}
        {f && f.properties.length === 0 && <Empty>No properties to report.</Empty>}
        {f && f.properties.length > 0 && (
          <>
            <div className="stats">
              <Stat label={f.yearOver ? "Rents received" : "Rents received so far"} value={money(f.rents, "USD")} />
              <Stat label="Costs paid" value={money(f.expenses, "USD")} />
              <Stat label={f.net < 0 ? "Loss" : "Income"} value={money(f.net, "USD")} />
            </div>
            <ul className="muted small">
              {f.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </>
        )}
      </section>
      {f?.properties.map((p) => (
        <PropertyPanel key={p.propertyId} form={p} onAdd={canManage ? () => setAdding({ propertyId: p.propertyId }) : undefined} />
      ))}
      {isStaff && <OtherCosts year={year} adding={adding} onAdding={setAdding} />}
    </>
  );
}

function PropertyPanel({ form: p, onAdd }: { form: PropertyForm; onAdd?: () => void }) {
  return (
    <section className="panel" aria-label={p.address}>
      <div className="row spread">
        <h2>{p.address}</h2>
        {onAdd && (
          <button className="button small" onClick={onAdd}>
            Add a cost
          </button>
        )}
      </div>
      {p.share !== 100 && <p className="muted small">Your {p.share}% share</p>}
      <table>
        <thead>
          <tr>
            <th className="num">Line</th>
            <th>Item</th>
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="num">2</td>
            <td>Days rented</td>
            <td className="num">{p.daysRented}</td>
          </tr>
          <tr>
            <td className="num">3</td>
            <td>Rents received</td>
            <td className="num">{money(p.rents, "USD")}</td>
          </tr>
          {p.expenses.map((l) => (
            <tr key={l.number}>
              <td className="num">{l.number}</td>
              <td>{l.name}</td>
              <td className="num">{money(l.amount, "USD")}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="num">20</td>
            <td>Total expenses</td>
            <td className="num">{money(p.totalExpenses, "USD")}</td>
          </tr>
          <tr>
            <td className="num">21</td>
            <td>{p.net < 0 ? "Loss" : "Income"}</td>
            <td className="num">{money(p.net, "USD")}</td>
          </tr>
        </tfoot>
      </table>
      {p.missing.length > 0 && <p className="notice warn small">Nothing recorded for: {p.missing.join(", ")}.</p>}
      {p.large.length > 0 && (
        <p className="small">
          Repair or improvement? Ask your accountant about:{" "}
          {p.large.map((b) => `${b.vendor ?? "a vendor"}, ${money(b.amount, "USD")} on ${date(b.paidOn)}`).join("; ")}.
        </p>
      )}
    </section>
  );
}

/** Costs that never were a repair bill here. For the tax year only: they change no other report. */
function OtherCosts({ year, adding, onAdding }: {
  year: number;
  adding: { propertyId?: string } | null;
  onAdding: (a: { propertyId?: string } | null) => void;
}) {
  const { canManage } = useOrg();
  const expenses = useExpenses(year);
  const homes = useProperties();
  const remove = useDeleteExpense();
  const [editing, setEditing] = useState<Expense | null>(null);
  const address = new Map((homes.data ?? []).map((h) => [h.id, h.line1]));
  return (
    <section className="panel stack" aria-labelledby="other-costs-title">
      <div className="row spread">
        <h2 id="other-costs-title">Other costs in {year}</h2>
        {canManage && !adding && !editing && (
          <button className="button small" onClick={() => onAdding({})}>
            Add a cost
          </button>
        )}
      </div>
      <p className="muted small">
        Mortgage interest, insurance, property tax and anything else that wasn't a repair bill here. Used for taxes only: they don't
        change your other reports, and aren't taken off what owners are paid.
      </p>
      {(adding || editing) && (
        <CostForm
          key={editing?.id ?? adding?.propertyId ?? "new"}
          year={year}
          expense={editing ?? undefined}
          propertyId={adding?.propertyId}
          onDone={() => {
            onAdding(null);
            setEditing(null);
          }}
        />
      )}
      {expenses.isPending && <Loading what="costs" />}
      {expenses.isError && <ErrorBox error={expenses.error} />}
      {remove.isError && <ErrorBox error={remove.error} />}
      {expenses.data && expenses.data.length === 0 && !adding && <Empty>None yet for {year}.</Empty>}
      {expenses.data && expenses.data.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Paid to</th>
              <th>Kind</th>
              <th>Property</th>
              <th>Paid on</th>
              <th className="num">Amount</th>
              {canManage && <th />}
            </tr>
          </thead>
          <tbody>
            {expenses.data.map((e) => (
              <tr key={e.id}>
                <td>
                  {e.payee}
                  {e.note && <div className="muted small">{e.note}</div>}
                </td>
                <td>{EXPENSE_LINES[e.line]}</td>
                <td>{address.get(e.propertyId) ?? "—"}</td>
                <td>{date(e.paidOn)}</td>
                <td className="num">{money(e.amount.amount, e.amount.currency)}</td>
                {canManage && (
                  <td className="actions-cell">
                    <button className="button small" onClick={() => { onAdding(null); setEditing(e); }}>
                      Edit
                    </button>
                    <button
                      className="button small"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(`Remove ${e.payee}, ${money(e.amount.amount, e.amount.currency)}?`)) remove.mutate(e.id);
                      }}
                    >
                      Remove
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function CostForm({ year, expense, propertyId, onDone }: { year: number; expense?: Expense; propertyId?: string; onDone: () => void }) {
  const homes = useProperties();
  const vendors = useVendors();
  const save = useSaveExpense();
  const lastDay = `${year}-12-31` < today() ? `${year}-12-31` : today();
  const [home, setHome] = useState(expense?.propertyId ?? propertyId ?? "");
  const [line, setLine] = useState<ExpenseLine>(expense?.line ?? "MORTGAGE_INTEREST");
  const [payee, setPayee] = useState(expense?.payee ?? "");
  const [vendorId, setVendorId] = useState(expense?.vendorId ?? "");
  const [amount, setAmount] = useState(expense ? String(expense.amount.amount) : "");
  const [paidOn, setPaidOn] = useState(expense?.paidOn ?? lastDay);
  const [method, setMethod] = useState<ExpenseMethod | "">(expense?.method ?? "");
  const [note, setNote] = useState(expense?.note ?? "");
  const property = home || (homes.data?.length === 1 ? homes.data[0]!.id : "");
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          {
            id: expense?.id,
            expense: {
              propertyId: property, line, payee: payee.trim(), vendorId: vendorId || undefined, amount: Number(amount).toFixed(2), paidOn,
              method: method || undefined, note: note.trim() || undefined,
            },
          },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="toolbar">
        <label className="field">
          <span>Property</span>
          <select required value={property} onChange={(e) => setHome(e.target.value)}>
            <option value="">Choose…</option>
            {(homes.data ?? []).map((h) => (
              <option key={h.id} value={h.id}>
                {h.line1}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Kind</span>
          <select value={line} onChange={(e) => setLine(e.target.value as ExpenseLine)}>
            {(Object.keys(EXPENSE_LINES) as ExpenseLine[]).map((l) => (
              <option key={l} value={l}>
                {EXPENSE_LINES[l]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Paid to</span>
          <input autoFocus required maxLength={200} value={payee} onChange={(e) => setPayee(e.target.value)} />
        </label>
        <label className="field">
          <span>Amount ($)</span>
          <input required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>Paid on</span>
          <input required type="date" min={`${year}-01-01`} max={lastDay} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </label>
      </div>
      <div className="toolbar">
        <label className="field">
          <span>One of your vendors?</span>
          <select
            value={vendorId}
            onChange={(e) => {
              setVendorId(e.target.value);
              const v = vendors.data?.find((x) => x.id === e.target.value);
              if (v && !payee.trim()) setPayee(v.name);
            }}
          >
            <option value="">No</option>
            {(vendors.data ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>How it was paid</span>
          <select required={vendorId !== ""} value={method} onChange={(e) => setMethod(e.target.value as ExpenseMethod | "")}>
            <option value="">Not said</option>
            <option value="CHECK">Check</option>
            <option value="BANK_TRANSFER">Bank transfer or Zelle</option>
            <option value="CARD">Card, or PayPal/Venmo business</option>
            <option value="CASH">Cash</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="field">
          <span>Note (optional)</span>
          <input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <p className="muted small">
        One payment, or the whole year's total. For a mortgage, only the interest counts: it's on the lender's Form 1098.
      </p>
      {save.isError && <ErrorBox error={save.error} />}
      <div className="row">
        <button className="button small primary" disabled={save.isPending || !property}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---- 1099-NEC ----

const WORDS: Record<Vendor1099["status"], { text: string; tone: string }> = {
  READY: { text: "Send a 1099", tone: "info" },
  NEEDS_W9: { text: "Send a 1099: W-9 missing", tone: "warn" },
  BELOW_LIMIT: { text: "Under the limit", tone: "neutral" },
  CORPORATION: { text: "Not needed: corporation", tone: "neutral" },
  BY_CARD: { text: "Not needed: paid by card", tone: "neutral" },
};

/** Who was paid enough in the year to need a Form 1099-NEC, and whose W-9 is missing. */
export function Vendor1099Report() {
  const { canManage } = useOrg();
  const [year, setYear] = useState(() => defaultTaxYear());
  const report = useVendors1099(year);
  const [editing, setEditing] = useState<string | null>(null);
  const r = report.data;
  return (
    <section className="panel">
      <div className="toolbar">
        <YearField year={year} onChange={setYear} />
        <Downloads path="vendor-1099" query={{ year: String(year) }} />
      </div>
      {report.isPending && <Loading />}
      {report.isError && <ErrorBox error={report.error} />}
      {r && (
        <>
          <div className="stats">
            <Stat label={r.yearOver ? "Forms to send" : "Forms to send so far"} value={r.toSend} />
            <Stat label="To report" value={money(r.toReport, "USD")} />
            <Stat label="Due" value={date(r.dueOn)} />
          </div>
          <p className="muted small">
            A vendor paid {money(r.limit, "USD")} or more in {r.year} needs a Form 1099-NEC, from you to them and to the IRS. Not corporations,
            and not what you paid by card: the card company reports that. To help you fill in the forms, not tax advice.
          </p>
          {!r.limitSure && <p className="notice warn small">The IRS adjusts this limit each year. Check the one for {r.year} on irs.gov.</p>}
          {r.vendors.length === 0 ? (
            <Empty>No vendor was paid in {r.year}.</Empty>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th className="num">Paid</th>
                  <th className="num">By card</th>
                  <th className="num">To report</th>
                  <th>1099-NEC</th>
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {r.vendors.map((v) => (
                  <Fragment key={v.vendorId}>
                    <tr>
                      <td>
                        {v.name}
                        {v.legalName && (
                          <div className="muted small">
                            {v.legalName}
                            {v.w9ReceivedOn ? ` · W-9 received ${date(v.w9ReceivedOn)}` : ""}
                          </div>
                        )}
                      </td>
                      <td className="num">{money(v.paid, "USD")}</td>
                      <td className="num">{money(v.byCard, "USD")}</td>
                      <td className="num">{money(v.reportable, "USD")}</td>
                      <td>
                        <span className={`badge ${WORDS[v.status].tone}`}>{WORDS[v.status].text}</span>
                      </td>
                      {canManage && (
                        <td className="actions-cell">
                          <button className="button small" onClick={() => setEditing(editing === v.vendorId ? null : v.vendorId)}>
                            W-9 details
                          </button>
                        </td>
                      )}
                    </tr>
                    {editing === v.vendorId && (
                      <tr className="subrow">
                        <td colSpan={6}>
                          <VendorW9 vendor={v} onDone={() => setEditing(null)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
          <p className="muted small">
            Paid someone outside the app? Add it under Schedule E, Other costs, and choose the vendor. Payouts through the app are counted
            here: if your payment provider files 1099s for you, don't send a second one. See also <Link to="/bills">Vendor bills</Link>.
          </p>
        </>
      )}
    </section>
  );
}

function VendorW9({ vendor, onDone }: { vendor: Vendor1099; onDone: () => void }) {
  const save = useSaveVendorTax();
  return (
    <W9Form
      known={vendor}
      onDone={onDone}
      save={{ busy: save.isPending, error: save.error, go: (details) => save.mutate({ vendorId: vendor.vendorId, details }, { onSuccess: onDone }) }}
    />
  );
}

function OwnerW9({ owner, onDone }: { owner: Owner1099; onDone: () => void }) {
  const save = useSaveOwnerTax();
  return (
    <W9Form
      known={owner}
      onDone={onDone}
      save={{ busy: save.isPending, error: save.error, go: (details) => save.mutate({ owner: owner.owner, ...details }, { onSuccess: onDone }) }}
    />
  );
}

type KnownW9 = Pick<Vendor1099, "legalName" | "classification" | "address" | "w9ReceivedOn">;

function W9Form({ known: v, save, onDone }: {
  known: KnownW9;
  save: { busy: boolean; error: unknown; go: (details: VendorTaxInput) => void };
  onDone: () => void;
}) {
  const [legalName, setLegalName] = useState(v.legalName ?? "");
  const [classification, setClassification] = useState<Classification | "">(v.classification ?? "");
  const [address, setAddress] = useState(v.address ?? "");
  const [received, setReceived] = useState(v.w9ReceivedOn ?? "");
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!classification) return;
        save.go({ legalName: legalName.trim(), classification, address: address.trim() || undefined, w9ReceivedOn: received || undefined });
      }}
    >
      <div className="toolbar">
        <label className="field">
          <span>Legal name on the W-9</span>
          <input required maxLength={200} value={legalName} onChange={(e) => setLegalName(e.target.value)} />
        </label>
        <label className="field">
          <span>Taxed as</span>
          <select required value={classification} onChange={(e) => setClassification(e.target.value as Classification)}>
            <option value="">Choose…</option>
            <option value="INDIVIDUAL">Individual, sole proprietor or one-owner LLC</option>
            <option value="PARTNERSHIP">Partnership, or LLC taxed as one</option>
            <option value="C_CORPORATION">C corporation, or LLC taxed as one</option>
            <option value="S_CORPORATION">S corporation, or LLC taxed as one</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="field">
          <span>Address</span>
          <input maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <label className="field">
          <span>W-9 received on</span>
          <input type="date" max={today()} value={received} onChange={(e) => setReceived(e.target.value)} />
        </label>
      </div>
      <p className="muted small">Don't type their tax number: it isn't kept here. Take it from the W-9 when you fill in the form.</p>
      {save.error != null && <ErrorBox error={save.error} />}
      <div className="row">
        <button className="button small primary" disabled={save.busy}>
          {save.busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---- 1099-MISC, for owners ----

/** Rent a manager collects for an owner is reported to that owner: who needs a Form 1099-MISC, and whose W-9 is missing. */
export function Owner1099Report() {
  const [year, setYear] = useState(() => defaultTaxYear());
  const report = useOwners1099(year);
  const members = useMembers();
  const [editing, setEditing] = useState<string | null>(null);
  const name = (subject: string) => (Array.isArray(members.data) ? members.data.find((m) => m.subject === subject)?.email : undefined) ?? subject;
  const r = report.data;
  return (
    <section className="panel">
      <div className="toolbar">
        <YearField year={year} onChange={setYear} />
        <Downloads path="owner-1099" query={{ year: String(year) }} />
      </div>
      {report.isPending && <Loading />}
      {report.isError && <ErrorBox error={report.error} />}
      {r && (
        <>
          <div className="stats">
            <Stat label={r.complete ? "Forms to send" : "Forms to send so far"} value={r.toSend} />
            <Stat label="To report" value={money(r.toReport, "USD")} />
            <Stat label="To owners by" value={date(r.dueOn)} hint={`To the IRS by ${date(r.filePaperBy)} on paper, ${date(r.fileOnlineBy)} online`} />
          </div>
          <p className="muted small">
            If you manage a property for someone else, you report the rent you collected for them on Form 1099-MISC, box 1: the full amount, before
            your fee and repairs. It's needed from {money(r.limit, "USD")} a year, and not for corporations or for yourself. To help you fill in the forms,
            not tax advice.
          </p>
          {!r.limitSure && <p className="notice warn small">The IRS adjusts this limit each year. Check the one for {r.year} on irs.gov.</p>}
          {!r.complete && (
            <p className="notice warn small">
              {r.through ? `Counted to ${date(r.through)}. ` : `No statements approved for ${r.year} yet. `}
              Approve <Link to="/owner-payouts">owner statements</Link> to {date(`${r.year}-12-31`)} for the whole year.
            </p>
          )}
          {r.owners.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Owner</th>
                  <th className="num">Rent collected</th>
                  <th>1099-MISC</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {r.owners.map((o) => (
                  <Fragment key={o.owner}>
                    <tr>
                      <td>
                        {name(o.owner)}
                        {o.legalName && (
                          <div className="muted small">
                            {o.legalName}
                            {o.w9ReceivedOn ? ` · W-9 received ${date(o.w9ReceivedOn)}` : ""}
                          </div>
                        )}
                      </td>
                      <td className="num">{money(o.collected, "USD")}</td>
                      <td>
                        <span className={`badge ${WORDS[o.status].tone}`}>{WORDS[o.status].text}</span>
                      </td>
                      <td className="actions-cell">
                        <button className="button small" onClick={() => setEditing(editing === o.owner ? null : o.owner)}>
                          W-9 details
                        </button>
                      </td>
                    </tr>
                    {editing === o.owner && (
                      <tr className="subrow">
                        <td colSpan={4}>
                          <OwnerW9 owner={o} onDone={() => setEditing(null)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
