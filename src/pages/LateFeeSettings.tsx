import { useState } from "react";
import { useLateFeePolicy, useSaveLateFeePolicy, type LateFeePolicy } from "../api/leaseLife";
import { ErrorBox } from "../components/ui";
import { money } from "../lib/format";

const num = (v: number | null | undefined) => (v == null ? "" : String(v));

function inWords(p: LateFeePolicy): string {
  const fee = p.type === "FLAT" ? money(p.flatAmount?.amount, p.currency) : `${p.percent}% of the rent`;
  const cap = p.maxAmount ? `, at most ${money(p.maxAmount.amount, p.currency)}` : "";
  return `${fee}${cap}, once for each late month, after ${p.graceDays} ${p.graceDays === 1 ? "day" : "days"} of grace.`;
}

/** The late fee every lease here gets. None until it is set. */
export function LateFeeSettings() {
  const policy = useLateFeePolicy(true);
  const [editing, setEditing] = useState(false);
  if (policy.isPending) return null;
  return (
    <section className="panel stack" aria-labelledby="late-fee-title">
      <div className="row spread">
        <h2 id="late-fee-title">Late fee</h2>
        {!editing && !policy.isError && (
          <button className="button small" onClick={() => setEditing(true)}>
            {policy.data ? "Change" : "Set a late fee"}
          </button>
        )}
      </div>
      {policy.isError && <ErrorBox error={policy.error} />}
      {!editing && !policy.isError && <p>{policy.data ? inWords(policy.data) : "None: late rent is not charged extra."}</p>}
      {editing && <Editor policy={policy.data ?? undefined} onDone={() => setEditing(false)} />}
    </section>
  );
}

function Editor({ policy, onDone }: { policy?: LateFeePolicy; onDone: () => void }) {
  const save = useSaveLateFeePolicy();
  const currency = policy?.currency ?? "USD";
  const [type, setType] = useState<LateFeePolicy["type"]>(policy?.type ?? "FLAT");
  const [amount, setAmount] = useState(num(policy?.type === "PERCENT" ? policy.percent : policy?.flatAmount?.amount));
  const [cap, setCap] = useState(num(policy?.maxAmount?.amount));
  const [grace, setGrace] = useState(num(policy?.graceDays ?? 5));
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          {
            graceDays: Number(grace),
            type,
            flatAmount: type === "FLAT" ? { amount: Number(amount), currency } : null,
            percent: type === "PERCENT" ? Number(amount) : null,
            maxAmount: cap ? { amount: Number(cap), currency } : null,
            currency,
          },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="toolbar">
        <label className="field">
          <span>Kind</span>
          <select value={type} onChange={(e) => setType(e.target.value as LateFeePolicy["type"])}>
            <option value="FLAT">A set amount</option>
            <option value="PERCENT">A percentage of the rent</option>
          </select>
        </label>
        <label className="field">
          <span>{type === "FLAT" ? `Amount (${currency})` : "Percent"}</span>
          <input type="number" required min="0.01" max={type === "PERCENT" ? 100 : undefined} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>At most ({currency}, optional)</span>
          <input type="number" min="0.01" step="0.01" value={cap} onChange={(e) => setCap(e.target.value)} />
        </label>
        <label className="field">
          <span>Days of grace</span>
          <input type="number" required min="0" max="60" step="1" value={grace} onChange={(e) => setGrace(e.target.value)} />
        </label>
      </div>
      <p className="muted small">
        States and cities limit late fees and set grace periods, and your leases must allow the fee: check both first. It counts for
        rent that becomes late from now on.
      </p>
      <div className="row">
        <button className="button small primary" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
      {save.isError && <ErrorBox error={save.error} />}
    </form>
  );
}
