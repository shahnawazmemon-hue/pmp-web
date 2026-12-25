import { useState } from "react";
import { useCreateMakeReadyRepairs, useMakeReady, type MakeReadyJob } from "../api/batch5";
import { ErrorBox } from "../components/ui";
import { label, money } from "../lib/format";

/** Getting the unit ready for the next tenant: the jobs in order, from the move-out inspection and your notes. */
export function MakeReadyPanel({ leaseId }: { leaseId: string }) {
  const plan = useMakeReady(leaseId);
  const create = useCreateMakeReadyRepairs(leaseId);
  const [notes, setNotes] = useState("");
  const [keep, setKeep] = useState<Set<number>>(new Set());
  const p = plan.data;
  const cost = (j: MakeReadyJob) =>
    j.costLow != null && j.costHigh != null ? `${money(j.costLow, p!.currency)}–${money(j.costHigh, p!.currency)}` : "—";
  return (
    <section className="panel stack" aria-labelledby="make-ready-title">
      <h2 id="make-ready-title">Make-ready</h2>
      <p className="muted small">The work to get the unit ready for the next tenant, from the move-out inspection photos and your notes.</p>
      <label>
        Anything you already know (optional)
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Carpet in the bedroom is stained; blinds broken" />
      </label>
      <button
        className="button small"
        disabled={plan.isPending}
        onClick={() => plan.mutate(notes.trim() || undefined, { onSuccess: (r) => setKeep(new Set(r.jobs.map((_, i) => i))) })}
      >
        {plan.isPending ? "Planning…" : p ? "Plan again" : "Plan the turnover"}
      </button>
      {plan.error && <ErrorBox error={plan.error} />}
      {p && (
        <>
          <p>
            About <strong>{p.daysVacant} working days</strong> until it's ready{p.fromInspection ? ", from the inspection" : ""}.
          </p>
          <table>
            <thead>
              <tr>
                <th />
                <th>Step</th>
                <th>Job</th>
                <th>Trade</th>
                <th className="num">Days</th>
                <th className="num">Rough cost</th>
              </tr>
            </thead>
            <tbody>
              {p.jobs.map((j, i) => (
                <tr key={i}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Keep ${j.title}`}
                      checked={keep.has(i)}
                      onChange={(e) => {
                        const k = new Set(keep);
                        if (e.target.checked) k.add(i);
                        else k.delete(i);
                        setKeep(k);
                      }}
                    />
                  </td>
                  <td>{j.step}</td>
                  <td>
                    {j.title}
                    {j.room && <span className="muted"> · {j.room}</span>}
                    {j.description && <div className="muted small">{j.description}</div>}
                  </td>
                  <td>{label(j.trade)}</td>
                  <td className="num">{j.days}</td>
                  <td className="num">{cost(j)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {p.notes.length > 0 && (
            <ul className="small">
              {p.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <button
            className="button primary small"
            disabled={keep.size === 0 || create.isPending || create.isSuccess}
            onClick={() =>
              create.mutate(p.jobs.filter((_, i) => keep.has(i)).map((j) => ({ trade: j.trade, title: j.title, description: j.description })))
            }
          >
            {create.isSuccess ? `${create.data.requestIds.length} repairs created` : `Create ${keep.size} repairs`}
          </button>
          {create.error && <ErrorBox error={create.error} />}
        </>
      )}
    </section>
  );
}
