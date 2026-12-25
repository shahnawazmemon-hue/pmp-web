import { useState } from "react";
import {
  useDepositStatement,
  useIssueDeposit,
  useSuggestDeposit,
  type DepositStatement,
  type StatementLineKind,
} from "../api/aiTools";
import { useAssistant } from "../api/assistant";
import { ErrorBox } from "../components/ui";
import { money } from "../lib/format";

interface Line {
  kind: StatementLineKind;
  description: string;
  amount: string;
  note?: string;
}

const KINDS: { value: StatementLineKind; label: string }[] = [
  { value: "DAMAGE", label: "Damage" },
  { value: "CLEANING", label: "Cleaning" },
  { value: "OTHER", label: "Other deduction" },
  { value: "RENT_CREDIT", label: "Credit to the tenant" },
];

/**
 * The move-out deposit statement. The assistant suggests lines from the inspections' photos and the
 * repairs since move-out; the manager puts the costs, checks it, previews and issues it.
 */
export function DepositPanel({ leaseId, currency }: { leaseId: string; currency: string }) {
  const assistant = useAssistant();
  const statement = useDepositStatement(leaseId, true);
  const suggest = useSuggestDeposit(leaseId);
  const issue = useIssueDeposit(leaseId);
  const [lines, setLines] = useState<Line[]>([]);
  const [preview, setPreview] = useState<DepositStatement>();

  if (statement.data) return <Issued s={statement.data} />;

  const ready = lines.every((l) => l.description.trim() && /^\d{1,15}(\.\d{1,4})?$/.test(l.amount));
  const body = (p: boolean) => ({
    currency,
    preview: p,
    lines: lines.map((l) => ({ kind: l.kind, description: l.description.trim(), amount: l.amount })),
  });
  const set = (i: number, patch: Partial<Line>) => {
    setPreview(undefined);
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  };

  return (
    <section className="panel stack" aria-labelledby="deposit-title">
      <h2 id="deposit-title">Deposit statement</h2>
      <p className="muted small">
        What's deducted from the deposit and what's refunded. Ordinary wear can't be deducted. Many states set a deadline
        for sending this; check yours.
      </p>
      {assistant.data?.enabled && (
        <div className="row">
          <button
            className="button small"
            disabled={suggest.isPending}
            onClick={() =>
              suggest.mutate(undefined, {
                onSuccess: (s) => {
                  setPreview(undefined);
                  setLines(
                    s.lines.map((l) => ({
                      kind: l.kind,
                      description: l.description,
                      amount: l.amount != null ? String(l.amount) : "",
                      note: l.note,
                    })),
                  );
                },
              })
            }
          >
            {suggest.isPending ? "Comparing the photos…" : "Suggest from inspections and repairs"}
          </button>
        </div>
      )}
      {suggest.isError && <ErrorBox error={suggest.error} />}
      {suggest.data && (
        <div className="small stack" role="status">
          {suggest.data.inspectionsNote && <p className="muted">{suggest.data.inspectionsNote}</p>}
          {suggest.data.wear.length > 0 && (
            <p className="muted">
              Ordinary wear, not deductible: {suggest.data.wear.map((w) => `${w.room} (${w.findings.join("; ")})`).join(" · ")}
            </p>
          )}
          {suggest.data.unclear.length > 0 && (
            <p className="muted">Look at these yourself: {suggest.data.unclear.map((u) => u.room).join(", ")}</p>
          )}
          <p className="muted">Suggestions only: put each cost, and remove anything that's wear or not the tenant's doing.</p>
        </div>
      )}

      {lines.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Kind</th>
              <th>What</th>
              <th className="num">Amount ({currency})</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td>
                  <select aria-label="Kind" value={l.kind} onChange={(e) => set(i, { kind: e.target.value as StatementLineKind })}>
                    {KINDS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input aria-label="What" value={l.description} maxLength={200} onChange={(e) => set(i, { description: e.target.value })} />
                  {l.note && <div className="muted small">{l.note}</div>}
                </td>
                <td className="num">
                  <input
                    aria-label="Amount"
                    inputMode="decimal"
                    value={l.amount}
                    placeholder="Cost"
                    onChange={(e) => set(i, { amount: e.target.value.trim() })}
                  />
                </td>
                <td>
                  <button className="button small" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="row">
        <button className="button small" onClick={() => setLines((ls) => [...ls, { kind: "DAMAGE", description: "", amount: "" }])}>
          Add a line
        </button>
        <button
          className="button small"
          disabled={!ready || issue.isPending}
          onClick={() => issue.mutate(body(true), { onSuccess: setPreview })}
        >
          Preview
        </button>
        <button
          className="button small primary"
          disabled={!ready || !preview || issue.isPending}
          onClick={() => {
            if (confirm("Issue the deposit statement? The tenant sees it, and it can't be changed.")) issue.mutate(body(false));
          }}
        >
          Issue statement
        </button>
      </div>
      {!ready && lines.length > 0 && <p className="muted small">Put a description and an amount on every line.</p>}
      {issue.isError && <ErrorBox error={issue.error} />}
      {preview && <Totals s={preview} />}
    </section>
  );
}

function Totals({ s }: { s: DepositStatement }) {
  const m = (x: { amount: number; currency: string }) => money(x.amount, x.currency);
  return (
    <dl className="prospect-detail">
      <dt>Deposit held</dt>
      <dd>{m(s.depositHeld)}</dd>
      <dt>Deductions</dt>
      <dd>{m(s.deductions)}</dd>
      {s.credits.amount > 0 && (
        <>
          <dt>Credits</dt>
          <dd>{m(s.credits)}</dd>
        </>
      )}
      {s.owedBefore.amount > 0 && (
        <>
          <dt>Unpaid before</dt>
          <dd>{m(s.owedBefore)}</dd>
        </>
      )}
      <dt>Refund to the tenant</dt>
      <dd>{m(s.refund)}</dd>
      {s.balanceDue.amount > 0 && (
        <>
          <dt>Still owed by the tenant</dt>
          <dd>{m(s.balanceDue)}</dd>
        </>
      )}
    </dl>
  );
}

function Issued({ s }: { s: DepositStatement }) {
  return (
    <section className="panel stack">
      <h2>Deposit statement</h2>
      <p className="muted small">Issued{s.issuedAt ? ` ${new Date(s.issuedAt).toLocaleDateString()}` : ""}.</p>
      <ul>
        {s.lines.map((l, i) => (
          <li key={i}>
            {l.description}: {money(l.amount.amount, l.amount.currency)}
          </li>
        ))}
      </ul>
      <Totals s={s} />
    </section>
  );
}
