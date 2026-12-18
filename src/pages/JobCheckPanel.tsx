import { useAssistant, useCheckJob, type CostVerdict, type WorkVerdict } from "../api/assistant";
import { useSendMessage } from "../api/tracking";
import type { WorkOrder } from "../api/types";
import { ErrorBox } from "../components/ui";
import { money } from "../lib/format";

const COST: Record<CostVerdict, { text: string; tone: string }> = {
  IN_LINE: { text: "Price in line", tone: "good" },
  ABOVE_ESTIMATE: { text: "Above the estimate", tone: "warn" },
  ABOVE_QUOTE: { text: "Above the quote", tone: "bad" },
  ABOVE_LIMIT: { text: "Above the approved limit", tone: "bad" },
  NO_ESTIMATE: { text: "No estimate to compare", tone: "neutral" },
  NO_INVOICE: { text: "No invoice amount", tone: "neutral" },
};

const WORK: Record<WorkVerdict, { text: string; tone: string }> = {
  LOOKS_DONE: { text: "Photos show it fixed", tone: "good" },
  UNCLEAR: { text: "Photos unclear", tone: "warn" },
  NOT_SHOWN: { text: "Photos don't show the fix", tone: "bad" },
  NO_PHOTOS: { text: "No photos after the work", tone: "warn" },
};

/**
 * Before approving a finished job: the assistant compares the price with the quote, the approved limit
 * and the estimate, and the photos from after the work with those from before. The manager decides.
 */
export function JobCheckPanel({ job }: { job: WorkOrder }) {
  const assistant = useAssistant();
  const check = useCheckJob(job.id);
  const ask = useSendMessage(job.id);
  if (!assistant.data?.enabled || job.status !== "COMPLETED") return null;
  const c = check.data;

  return (
    <section className="panel stack" aria-labelledby="check-title">
      <div className="row">
        <h2 id="check-title">Check the work</h2>
        <button className="button small" disabled={check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? "Checking…" : c ? "Check again" : "Check price and photos"}
        </button>
      </div>
      {!c && !check.isPending && (
        <p className="muted small">Compares the invoice with the quote and estimate, and the photos after the work with those from before.</p>
      )}
      {check.isError && <ErrorBox error={check.error} />}
      {c && (
        <div className="stack" role="status">
          <div>
            <span className={`badge ${COST[c.cost.verdict].tone}`}>{COST[c.cost.verdict].text}</span>{" "}
            <span className="small">{c.cost.note}</span>
            <p className="muted small">
              {c.cost.invoice && <>Invoice {money(c.cost.invoice.amount, c.cost.invoice.currency)}</>}
              {c.cost.quote && <> · quote {money(c.cost.quote.amount, c.cost.quote.currency)}</>}
              {c.cost.costLimit && <> · limit {money(c.cost.costLimit.amount, c.cost.costLimit.currency)}</>}
              {c.cost.estimateLow && c.cost.estimateHigh && (
                <>
                  {" "}· estimate {money(c.cost.estimateLow.amount, c.cost.estimateLow.currency)}–
                  {money(c.cost.estimateHigh.amount, c.cost.estimateHigh.currency)}
                </>
              )}
            </p>
          </div>
          <div>
            <span className={`badge ${WORK[c.work.verdict].tone}`}>{WORK[c.work.verdict].text}</span>{" "}
            <span className="muted small">
              {c.work.beforePhotos} before · {c.work.afterPhotos} after
            </span>
            {c.work.findings.length > 0 && (
              <ul className="small">
                {c.work.findings.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
          </div>
          {c.work.ask && (
            <div className="row small">
              <span>Ask the vendor: “{c.work.ask}”</span>
              <button className="button small" disabled={ask.isPending || ask.isSuccess} onClick={() => ask.mutate(c.work.ask!)}>
                {ask.isSuccess ? "Sent in the chat" : "Send in the job chat"}
              </button>
            </div>
          )}
          {ask.isError && <ErrorBox error={ask.error} />}
          <p className="muted small">The assistant's view, to help you decide. It can be wrong; look at the photos yourself.</p>
        </div>
      )}
    </section>
  );
}
