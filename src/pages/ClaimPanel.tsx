import { useState } from "react";
import { useApi } from "../api/ApiProvider";
import { useClaimSummary } from "../api/batch5";
import { ErrorBox, saveFile } from "../components/ui";
import { money } from "../lib/format";

/** Damage to claim on insurance: a summary from this repair's record, and a pack with its photos and invoices. */
export function ClaimPanel({ requestId }: { requestId: string }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const claim = useClaimSummary(requestId, open);
  const [error, setError] = useState<unknown>();
  const c = claim.data;
  async function download() {
    setError(undefined);
    try {
      const { blob, filename } = await api.download(`/v1/service-requests/${requestId}/claim-pack`);
      saveFile(blob, filename);
    } catch (e) {
      setError(e);
    }
  }
  return (
    <section className="panel stack" aria-labelledby="claim-title">
      <h2 id="claim-title">Insurance claim</h2>
      {!open ? (
        <button className="button small" onClick={() => setOpen(true)}>
          Prepare a claim pack
        </button>
      ) : claim.isPending ? (
        <p className="muted">Writing the summary…</p>
      ) : claim.error ? (
        <ErrorBox error={claim.error} />
      ) : (
        c && (
          <>
            <p>{c.summary}</p>
            <ul className="small">
              {c.timeline.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {c.costs.length > 0 && <p>Cost so far: {money(c.total, c.currency)}</p>}
            <p className="muted small">
              {c.photos} photos and videos, {c.invoices} invoices. Still to add: {c.missing.join("; ")}.
            </p>
            <button className="button primary small" onClick={() => void download()}>
              Download the pack (zip)
            </button>
            <p className="muted small">Written from this repair's record. Check it before sending it to your insurer.</p>
          </>
        )
      )}
      {error != null && <ErrorBox error={error} />}
    </section>
  );
}
