import { useState } from "react";
import { Link } from "react-router";
import { useMatchStatement, type BankRow } from "../api/batch7";
import { useMarkPaid } from "../api/house";
import { useBillAction } from "../api/queries";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, PageHeader, Stat } from "../components/ui";
import { date, money } from "../lib/format";

type Show = BankRow["status"];
const TABS: { status: Show; text: string }[] = [
  { status: "TO_CONFIRM", text: "To confirm" },
  { status: "UNKNOWN", text: "Not on record" },
  { status: "RECORDED", text: "Already recorded" },
];

/** A bank statement set against what's on record. Nothing changes until the person marks a bill or cost paid. */
export function BankStatementPage() {
  const { canManage, org } = useOrg();
  const match = useMatchStatement();
  const [file, setFile] = useState<File>();
  const [flip, setFlip] = useState(false);
  const [show, setShow] = useState<Show>("TO_CONFIRM");
  // Kept here, so a line stays "Marked paid" when the person looks at another tab and comes back
  const [paid, setPaid] = useState<ReadonlySet<string>>(new Set());
  const m = match.data;
  const run = (f: File, flipped: boolean) => match.mutate({ file: f, flip: flipped }, { onSuccess: (r) => setShow(r.toConfirm > 0 ? "TO_CONFIRM" : "UNKNOWN") });
  const rows = m?.rows.filter((r) => r.status === show) ?? [];
  const household = org.kind === "HOUSEHOLD";

  return (
    <>
      <PageHeader
        title="Bank statement"
        subtitle={household ? "See which bills your bank says are paid." : "See which vendor bills and rent payments your bank statement agrees with."}
      />
      {!canManage && <p className="notice warn">Only an admin or manager can match a bank statement.</p>}
      {canManage && (
        <section className="panel stack">
          <div className="row">
            <label className="button primary file-button">
              {match.isPending ? "Reading…" : file ? "Choose another file" : "Choose a statement"}
              <input
                type="file"
                hidden
                accept=".csv,.ofx,.qfx,.pdf,text/csv,application/pdf"
                aria-label="Statement file"
                disabled={match.isPending}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setFile(f);
                  setFlip(false);
                  run(f, false);
                }}
              />
            </label>
            {file && <span className="small">{file.name}</span>}
            {file && (
              <label className="small">
                <input
                  type="checkbox"
                  checked={flip}
                  disabled={match.isPending}
                  onChange={(e) => {
                    setFlip(e.target.checked);
                    run(file, e.target.checked);
                  }}
                />{" "}
                Amounts are money out (some card statements)
              </label>
            )}
          </div>
          <p className="muted small">
            CSV, OFX or QFX downloaded from your bank works best; a PDF works too. The file is read once and not kept.
          </p>
          {match.isError && <ErrorBox error={match.error} />}
        </section>
      )}
      {m && (
        <>
          <section className="stats">
            <Stat label="Statement" value={`${date(m.from)} – ${date(m.to)}`} />
            <Stat label="Already recorded" value={m.recorded} />
            <Stat label="To confirm" value={m.toConfirm} />
            <Stat label="Not on record" value={m.unknown} />
          </section>
          {m.notes.map((n) => (
            <p key={n} className="notice info">
              {n}
            </p>
          ))}
          <div className="segmented" role="tablist" aria-label="Statement lines">
            {TABS.map((t) => (
              <button key={t.status} role="tab" aria-selected={show === t.status} className={show === t.status ? "on" : ""} onClick={() => setShow(t.status)}>
                {t.text}
              </button>
            ))}
          </div>
          <section className="panel">
            {rows.length === 0 && <Empty>No lines here.</Empty>}
            {rows.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>On the statement</th>
                    <th className="num">Amount</th>
                    {show !== "UNKNOWN" && <th>On record</th>}
                    {show === "TO_CONFIRM" && <th />}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <Line key={`${r.date}-${r.entry?.id ?? ""}-${i}`} row={r} done={!!r.entry && paid.has(r.entry.id)} onPaid={(id) => setPaid((p) => new Set(p).add(id))} />
                  ))}
                </tbody>
              </table>
            )}
          </section>
          {m.notOnStatement.length > 0 && (
            <section className="panel stack">
              <h2>Marked paid, but not on this statement</h2>
              <p className="muted small">A check not cashed yet, another account, or a mistake.</p>
              <table>
                <tbody>
                  {m.notOnStatement.map((e) => (
                    <tr key={e.id}>
                      <td>{date(e.on)}</td>
                      <td>
                        {e.who} <span className="muted small">{e.what}</span>
                      </td>
                      <td className="num">{money(e.amount, "USD")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </>
  );
}

function Line({ row, done, onPaid }: { row: BankRow; done: boolean; onPaid: (id: string) => void }) {
  const bill = useBillAction();
  const cost = useMarkPaid();
  const busy = bill.isPending || cost.isPending;
  const error = bill.error ?? cost.error;
  const e = row.entry;
  function confirmIt() {
    if (!e) return;
    const onSuccess = () => onPaid(e.id);
    if (row.action === "RECORD_BILL") {
      bill.mutate({
        billId: e.id,
        action: { kind: "record-payment", method: /\bche(ck|que)\b/i.test(row.description) ? "CHECK" : "BANK_TRANSFER", reference: row.description.slice(0, 100), paidOn: row.date },
      }, { onSuccess });
    } else cost.mutate({ id: e.id, paidOn: row.date }, { onSuccess });
  }
  return (
    <>
      <tr>
        <td>{date(row.date)}</td>
        <td>{row.description}</td>
        <td className="num">{money(row.amount, "USD")}</td>
        {row.status !== "UNKNOWN" && (
          <td>
            {e?.leaseId ? <Link to={`/leases/${e.leaseId}`}>{e.who || "Tenant"}</Link> : e?.who} <span className="muted small">{e?.what}</span>
            {!row.sure && <span className="badge warn">Same amount, check the name</span>}
          </td>
        )}
        {row.status === "TO_CONFIRM" && (
          <td className="row-actions">
            {done ? (
              <span className="badge good">Marked paid</span>
            ) : row.action === "APPROVE_FIRST" ? (
              <Link to="/bills">Approve it first</Link>
            ) : (
              <button className="button small primary" disabled={busy} onClick={confirmIt}>
                {busy ? "Saving…" : "Mark paid"}
              </button>
            )}
          </td>
        )}
      </tr>
      {error && (
        <tr className="subrow">
          <td colSpan={5}>
            <ErrorBox error={error} />
            <p className="muted small">If you sign in again, choose the statement again afterwards: it wasn't kept.</p>
          </td>
        </tr>
      )}
    </>
  );
}
