import type { PriceCheck, PriceVerdict } from "../api/assistant";
import type { Money } from "../api/types";
import { date, money } from "../lib/format";

const VERDICT: Record<PriceVerdict, { text: string; tone: string }> = {
  TYPICAL: { text: "In line", tone: "good" },
  ABOVE_TYPICAL: { text: "Above the usual", tone: "warn" },
  WELL_ABOVE: { text: "Well above the usual", tone: "bad" },
  UNUSUALLY_LOW: { text: "Unusually low", tone: "warn" },
  NOT_ENOUGH_DATA: { text: "Not enough to compare", tone: "neutral" },
};

/** What a bill was set against: similar bills here, the verdict, and the assistant's view. */
export function PriceCheckPanel({ check, currency }: { check: PriceCheck; currency: Money["currency"] }) {
  return (
    <div className="stack small" role="status">
      <p>
        <span className={`badge ${VERDICT[check.verdict].tone}`}>{VERDICT[check.verdict].text}</span> {check.note}
      </p>
      {check.comment && <p>{check.comment}</p>}
      {check.ask && <p>Worth asking the vendor: “{check.ask}”</p>}
      {check.similar.length > 0 && (
        <details>
          <summary>Similar jobs ({check.similar.length})</summary>
          <ul>
            {check.similar.map((s, i) => (
              <li key={i}>
                {s.invoicedOn && <>{date(s.invoicedOn)}: </>}
                {s.title} · {money(s.amount, currency)}
                {s.sameProperty && <span className="muted"> (this property)</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="muted">Advice to help you decide; you approve or reject the bill.</p>
    </div>
  );
}
