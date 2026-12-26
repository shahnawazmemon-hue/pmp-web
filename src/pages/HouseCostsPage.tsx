import { Fragment, useState } from "react";
import { SavedParts } from "./SavedParts";
import { BillParts, blankParts, partsTotal, readingSaid, savedParts, toRows, type PartRow } from "./BillParts";
import { UsagePanel } from "./UsagePanel";
import { SavingsPanel } from "./SavingsPanel";
import { TrendsPanel } from "./TrendsPanel";
import { useAssistant } from "../api/assistant";
import {
  CATEGORIES,
  EVERY,
  TAX_TAGS,
  categoryLabel,
  tagLabel,
  useAttachReceipt,
  useDeleteCost,
  useHouseCosts,
  useHouseSummary,
  useMarkPaid,
  useReadBillParts,
  useReadHouseBill,
  useRecurring,
  useSaveCost,
  useSaveRecurring,
  useStopRecurring,
  type CostInput,
  type Every,
  type HouseCategory,
  type HouseCost,
  type TaxTag,
} from "../api/house";
import { useHome } from "../api/home";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, PageHeader, Stat } from "../components/ui";
import { date, money, today } from "../lib/format";

/**
 * What the house costs: bills read by the assistant or typed in, recurring costs that remind, and every
 * cost with whether it's paid. The homeowner checks anything read before it is saved.
 */
export function HouseCostsPage() {
  const { canManage } = useOrg();
  const summary = useHouseSummary();
  const houseId = useHome().data?.homeowner?.houseId;
  const [year, setYear] = useState<number | undefined>(new Date().getFullYear());
  const [category, setCategory] = useState<HouseCategory | "">("");
  const [unpaid, setUnpaid] = useState(false);
  const costs = useHouseCosts({ year, category: category || undefined, unpaid: unpaid || undefined });
  const s = summary.data;
  const cur = s?.currency ?? "USD";

  return (
    <>
      <PageHeader title="House costs" subtitle="Bills, tax items, the mortgage, insurance, HOA, repairs and improvements" />
      {s && (
        <section className="stats">
          <Stat label="This month" value={money(s.thisMonth, cur)} />
          <Stat label="This year" value={money(s.thisYear, cur)} />
          <Stat label="Utilities this year" value={money(s.utilitiesThisYear, cur)} />
          <Stat label="Unpaid" value={s.unpaid} />
        </section>
      )}
      <UsagePanel />
      <TrendsPanel />
      <SavingsPanel />
      {canManage && houseId && <AddCost houseId={houseId} />}
      {canManage && !houseId && <p className="notice warn">Add your house first, from Home.</p>}

      <section className="panel">
        <div className="filters">
          <label>
            Year{" "}
            <select value={year ?? ""} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : undefined)}>
              <option value="">All</option>
              {years().map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>{" "}
          <label>
            Kind{" "}
            <select value={category} onChange={(e) => setCategory(e.target.value as HouseCategory | "")}>
              <option value="">All</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>{" "}
          <label className="inline">
            <input type="checkbox" checked={unpaid} onChange={(e) => setUnpaid(e.target.checked)} /> Unpaid only
          </label>
        </div>
        {costs.isPending && <Loading what="costs" />}
        {costs.isError && <ErrorBox error={costs.error} />}
        {costs.data && costs.data.length === 0 && <Empty>No costs here yet.</Empty>}
        {costs.data && costs.data.length > 0 && <CostTable costs={costs.data} canManage={canManage} />}
      </section>

      <RecurringPanel canManage={canManage} />
    </>
  );
}

export function years(): number[] {
  const now = new Date().getFullYear();
  return [now, now - 1, now - 2, now - 3, now - 4, now - 5];
}

function CostTable({ costs, canManage }: { costs: HouseCost[]; canManage: boolean }) {
  const paid = useMarkPaid();
  const remove = useDeleteCost();
  const assistant = useAssistant();
  const [parting, setParting] = useState<string>();
  return (
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Kind</th>
          <th>Paid to</th>
          <th className="num">Amount</th>
          <th>Status</th>
          <th>Tax</th>
          {canManage && <th />}
        </tr>
      </thead>
      <tbody>
        {costs.map((c) => (
          <Fragment key={c.id}>
          <tr>
            <td>{date(c.billDate)}</td>
            <td>
              {categoryLabel(c.category)}
              {c.usage != null && <span className="muted small"> · {c.usage} {c.usageUnit}</span>}
              {(c.parts ?? []).map((p) => (
                <div key={p.category} className="muted small">
                  {categoryLabel(p.category)} {money(p.amount, c.amount.currency)}
                  {p.usage != null && ` · ${p.usage} ${p.usageUnit ?? ""}`}
                </div>
              ))}
            </td>
            <td>
              {c.payee}
              {c.source === "READ" && <span className="badge info">Read from bill</span>}
              {c.source === "REPAIR" && <span className="badge info">Repair</span>}
            </td>
            <td className="num">{money(c.amount.amount, c.amount.currency)}</td>
            <td>
              {c.paidOn ? (
                <span className="muted small">Paid {date(c.paidOn)}</span>
              ) : (
                <span className={c.dueOn && c.dueOn < today() ? "badge bad" : "badge warn"}>
                  {c.dueOn ? `Due ${date(c.dueOn)}` : "Unpaid"}
                </span>
              )}
            </td>
            <td className="small">
              {c.taxTag && (
                <>
                  {tagLabel(c.taxTag)}
                  {c.taxAmount != null && ` (${money(c.taxAmount, c.amount.currency)})`}
                </>
              )}
            </td>
            {canManage && (
              <td className="row-actions">
                {!c.paidOn && (
                  <button className="button small" disabled={paid.isPending} onClick={() => paid.mutate(c.id)}>
                    Mark paid
                  </button>
                )}
                {c.category === "UTILITIES" && (
                  <button className="button small" onClick={() => setParting(parting === c.id ? undefined : c.id)}>
                    {c.parts?.length ? "Edit its lines" : "Fill in its lines"}
                  </button>
                )}
                {c.source !== "REPAIR" && (
                  <button
                    className="button small"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (confirm(`Delete ${c.payee}, ${money(c.amount.amount, c.amount.currency)}?`)) remove.mutate(c.id);
                    }}
                  >
                    Delete
                  </button>
                )}
              </td>
            )}
          </tr>
          {parting === c.id && (
            <tr className="subrow">
              <td colSpan={7}>
                <SavedParts cost={c} canRead={assistant.data?.enabled ?? false} onDone={() => setParting(undefined)} />
              </td>
            </tr>
          )}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

interface Form {
  category: HouseCategory | "";
  payee: string;
  amount: string;
  billDate: string;
  dueOn: string;
  paidOn: string;
  periodStart: string;
  periodEnd: string;
  usage: string;
  usageUnit: string;
  taxTag: TaxTag | "";
  taxAmount: string;
  description: string;
}

const BLANK: Form = {
  category: "", payee: "", amount: "", billDate: today(), dueOn: "", paidOn: "", periodStart: "", periodEnd: "",
  usage: "", usageUnit: "", taxTag: "", taxAmount: "", description: "",
};

/** Adds a cost: read from a bill by the assistant (checked here before saving), or typed in. */
export function AddCost({ houseId, wait }: { houseId: string; wait?: number }) {
  const assistant = useAssistant();
  const read = useReadHouseBill(houseId, wait);
  const attach = useAttachReceipt(houseId, wait);
  const readParts = useReadBillParts();
  const save = useSaveCost();
  const [form, setForm] = useState<Form>(BLANK);
  const [documentId, setDocumentId] = useState<string>();
  const [wasRead, setWasRead] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [parts, setParts] = useState<PartRow[]>(blankParts);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const utility = CATEGORIES.find((c) => c.value === form.category)?.utility ?? false;
  const combined = form.category === "UTILITIES";
  const tooMuch = combined && Number(form.amount) > 0 && partsTotal(parts) > Number(form.amount);

  /** The assistant reads only the lines, from the bill already kept. */
  const fillParts = (id: string) =>
    readParts.mutate(id, { onSuccess: (found) => found.parts.length > 0 && setParts(toRows(found.parts)) });
  const keep = (file: File, thenFill: boolean) =>
    attach.mutate(file, {
      onSuccess: (d) => {
        setDocumentId(d.id);
        if (thenFill && assistant.data?.enabled) fillParts(d.id);
      },
    });
  function chooseKind(e: React.ChangeEvent<HTMLSelectElement>) {
    set("category")(e);
    // Called something else at first: now its lines are wanted
    if (e.target.value === "UTILITIES" && documentId && partsTotal(parts) === 0 && assistant.data?.enabled && !readParts.isPending) fillParts(documentId);
  }

  function readBill(file: File) {
    setOpen(true);
    readParts.reset();
    read.mutate(file, {
      onSuccess: ({ documentId: id, draft }) => {
        setDocumentId(id);
        setWasRead(true);
        setNotes(draft.notes);
        setParts(draft.parts?.length ? toRows(draft.parts) : blankParts());
        setForm((f) => ({
          ...f,
          category: draft.category ?? f.category,
          payee: draft.payee ?? f.payee,
          amount: draft.total ? String(draft.total.amount) : f.amount,
          billDate: draft.billDate ?? f.billDate,
          dueOn: draft.dueDate ?? "",
          periodStart: draft.periodStart ?? "",
          periodEnd: draft.periodEnd ?? "",
          usage: draft.usage != null ? String(draft.usage) : "",
          usageUnit: draft.usageUnit ?? "",
          taxTag: draft.taxPart ? (draft.category === "MORTGAGE" ? "MORTGAGE_INTEREST" : draft.category === "PROPERTY_TAX" ? "PROPERTY_TAX" : f.taxTag) : f.taxTag,
          taxAmount: draft.taxPart && draft.category === "MORTGAGE" ? String(draft.taxPart.amount) : "",
          description: draft.accountEnding ? `Account ending ${draft.accountEnding}` : f.description,
        }));
      },
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.category) return;
    const input: CostInput = {
      category: form.category,
      payee: form.payee,
      description: form.description || undefined,
      amount: Number(form.amount),
      currency: "USD",
      billDate: form.billDate,
      dueOn: form.dueOn || undefined,
      paidOn: form.paidOn || undefined,
      periodStart: utility && form.periodStart ? form.periodStart : undefined,
      periodEnd: utility && form.periodEnd ? form.periodEnd : undefined,
      usage: utility && !combined && form.usage ? Number(form.usage) : undefined,
      usageUnit: utility && !combined && form.usageUnit ? form.usageUnit : undefined,
      taxTag: form.taxTag || undefined,
      taxAmount: form.taxTag && form.taxAmount ? Number(form.taxAmount) : undefined,
      documentId,
      read: wasRead,
      parts: combined ? savedParts(parts) : undefined,
    };
    save.mutate({ input }, {
      onSuccess: () => {
        setForm(BLANK);
        setParts(blankParts());
        readParts.reset();
        setDocumentId(undefined);
        setWasRead(false);
        setNotes([]);
        setOpen(false);
      },
    });
  }

  return (
    <section className="panel add-cost">
      <h3>Add a bill</h3>
      <div className="row-actions">
        {assistant.data?.enabled && (
          <label className="button primary file-button">
            {read.isPending ? "Reading…" : "Read a bill (photo or PDF)"}
            <input type="file" accept="image/*,application/pdf" hidden disabled={read.isPending} aria-label="Bill file"
              onChange={(e) => e.target.files?.[0] && readBill(e.target.files[0])} />
          </label>
        )}
        <button className="button" onClick={() => setOpen((o) => !o)}>
          {open ? "Hide the form" : "Type it in"}
        </button>
      </div>
      {read.isError && <ErrorBox error={read.error} />}
      {open && (
        <form className="cost-form" onSubmit={submit}>
          {wasRead && (
            <p className="notice info">
              Read from your bill. Check every value before saving.
              {notes.length > 0 && ` To check: ${notes.join("; ")}.`}
            </p>
          )}
          <div className="grid-3">
            <label>
              Kind
              <select value={form.category} onChange={chooseKind} required>
                <option value="">Choose…</option>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Paid to
              <input value={form.payee} onChange={set("payee")} required maxLength={200} />
            </label>
            <label>
              Amount (USD)
              <input type="number" min="0.01" step="0.01" value={form.amount} onChange={set("amount")} required />
            </label>
            <label>
              Bill date
              <input type="date" value={form.billDate} onChange={set("billDate")} required />
            </label>
            <label>
              Due
              <input type="date" value={form.dueOn} onChange={set("dueOn")} />
            </label>
            <label>
              Paid on (if paid)
              <input type="date" value={form.paidOn} onChange={set("paidOn")} />
            </label>
            {utility && (
              <>
                <label>
                  Period from
                  <input type="date" value={form.periodStart} onChange={set("periodStart")} />
                </label>
                <label>
                  Period to
                  <input type="date" value={form.periodEnd} onChange={set("periodEnd")} />
                </label>
                {!combined && (
                  <label>
                    Usage
                    <span className="two-inline">
                      <input type="number" min="0" step="any" value={form.usage} onChange={set("usage")} aria-label="Usage" />
                      <input value={form.usageUnit} onChange={set("usageUnit")} placeholder="kWh" maxLength={20} aria-label="Unit" />
                    </span>
                  </label>
                )}
              </>
            )}
            <label>
              Counts for tax as
              <select value={form.taxTag} onChange={set("taxTag")}>
                <option value="">Doesn't</option>
                {TAX_TAGS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            {form.taxTag && (
              <label>
                Part that counts (if not all)
                <input type="number" min="0" step="0.01" value={form.taxAmount} onChange={set("taxAmount")}
                  placeholder={form.taxTag === "MORTGAGE_INTEREST" ? "The interest" : "All of it"} />
              </label>
            )}
            <label>
              Note
              <input value={form.description} onChange={set("description")} maxLength={500} />
            </label>
          </div>
          {combined && (
            <BillParts
              rows={parts}
              onChange={setParts}
              total={Number(form.amount) || 0}
              reader={
                assistant.data?.enabled
                  ? {
                      busy: readParts.isPending || attach.isPending,
                      onFill: documentId ? () => fillParts(documentId) : undefined,
                      onFile: (file) => keep(file, true),
                      error: readParts.error ?? undefined,
                      said: readParts.data && readingSaid(readParts.data),
                    }
                  : undefined
              }
            />
          )}
          {!wasRead && (
            <label className="small">
              Keep the receipt{" "}
              <input type="file" accept="image/*,application/pdf" disabled={attach.isPending}
                onChange={(e) => e.target.files?.[0] && keep(e.target.files[0], combined && partsTotal(parts) === 0)} />
              {attach.isPending && " uploading…"}
              {documentId && !attach.isPending && " kept"}
            </label>
          )}
          <div className="row-actions">
            <button className="button primary" disabled={save.isPending || !form.category || tooMuch || (combined && readParts.isPending)}>
              {save.isPending ? "Saving…" : "Save"}
            </button>
          </div>
          {save.isError && <ErrorBox error={save.error} />}
          {attach.isError && <ErrorBox error={attach.error} />}
        </form>
      )}
    </section>
  );
}

function RecurringPanel({ canManage }: { canManage: boolean }) {
  const recurring = useRecurring();
  const add = useSaveRecurring();
  const stop = useStopRecurring();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ category: "MORTGAGE" as HouseCategory, payee: "", amount: "", every: "MONTHLY" as Every, nextDue: "", remindDays: "5" });
  return (
    <section className="panel">
      <h3>Recurring costs</h3>
      <p className="muted small">You get a reminder before each is due; ones with a set amount are added as unpaid costs.</p>
      {recurring.isError && <ErrorBox error={recurring.error} />}
      {recurring.data && recurring.data.length === 0 && <Empty>None yet: add the mortgage, insurance or HOA dues.</Empty>}
      {recurring.data && recurring.data.length > 0 && (
        <table>
          <tbody>
            {recurring.data.map((r) => (
              <tr key={r.id} className={r.active ? "" : "muted"}>
                <td>{categoryLabel(r.category)}</td>
                <td>{r.payee}</td>
                <td className="num">{r.amount ? money(r.amount.amount, r.amount.currency) : "Varies"}</td>
                <td>{EVERY.find((e) => e.value === r.every)?.label}</td>
                <td>{r.active ? `Next due ${date(r.nextDue)}` : "Stopped"}</td>
                {canManage && (
                  <td>
                    {r.active && (
                      <button className="button small" onClick={() => stop.mutate(r.id)} disabled={stop.isPending}>
                        Stop
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {canManage && !adding && (
        <button className="button small" onClick={() => setAdding(true)}>
          Add a recurring cost
        </button>
      )}
      {canManage && adding && (
        <form
          className="cost-form grid-3"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(
              {
                category: f.category,
                payee: f.payee,
                amount: f.amount ? Number(f.amount) : undefined,
                currency: "USD",
                every: f.every,
                nextDue: f.nextDue,
                remindDays: Number(f.remindDays),
              },
              { onSuccess: () => setAdding(false) },
            );
          }}
        >
          <label>
            Kind
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as HouseCategory })}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Paid to
            <input value={f.payee} onChange={(e) => setF({ ...f, payee: e.target.value })} required />
          </label>
          <label>
            Usual amount (empty if it varies)
            <input type="number" min="0.01" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          </label>
          <label>
            How often
            <select value={f.every} onChange={(e) => setF({ ...f, every: e.target.value as Every })}>
              {EVERY.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Next due
            <input type="date" value={f.nextDue} onChange={(e) => setF({ ...f, nextDue: e.target.value })} required />
          </label>
          <label>
            Remind days before
            <input type="number" min="0" max="60" value={f.remindDays} onChange={(e) => setF({ ...f, remindDays: e.target.value })} />
          </label>
          <div className="row-actions">
            <button className="button primary small" disabled={add.isPending}>
              Save
            </button>
            <button type="button" className="button small" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
          {add.isError && <ErrorBox error={add.error} />}
        </form>
      )}
    </section>
  );
}
