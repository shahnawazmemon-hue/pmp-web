import { Link } from "react-router";
import { useAssistant } from "../api/assistant";
import {
  useAnalyseRepair,
  useRepairAnalyses,
  useRepairAnalysis,
  type AnalysisHeadline,
  type AnalysisPrice,
  type RepairAnalysis,
} from "../api/repairAnalysis";
import { ErrorBox } from "../components/ui";
import { dateTime, label, money } from "../lib/format";
import "./assessment.css";

const HEADLINE: Record<AnalysisHeadline, { text: string; tone: string }> = {
  FINE: { text: "Looks good", tone: "good" },
  NOT_SHOWN_YET: { text: "No photo shows the result", tone: "neutral" },
  KEEPS_COMING_BACK: { text: "Keeps coming back", tone: "warn" },
  QUESTION: { text: "Worth a question", tone: "bad" },
};

const PRICE: Record<AnalysisPrice, { text: string; tone: string }> = {
  FAIR: { text: "Fair price", tone: "good" },
  HIGH: { text: "On the high side", tone: "warn" },
  VERY_HIGH: { text: "Well above usual", tone: "bad" },
  UNUSUALLY_LOW: { text: "Unusually low", tone: "warn" },
  ABOVE_QUOTE: { text: "Above the quote", tone: "bad" },
  ABOVE_LIMIT: { text: "Above the approved limit", tone: "bad" },
  UNKNOWN: { text: "Nothing to compare with yet", tone: "neutral" },
  NO_INVOICE: { text: "No bill", tone: "neutral" },
};

const PHOTOS = {
  LOOKS_DONE: { text: "They show it fixed", tone: "good" },
  UNCLEAR: { text: "Not clear", tone: "warn" },
  NOT_SHOWN: { text: "They don't show the fix", tone: "bad" },
  NO_PHOTOS: { text: "None after the work", tone: "neutral" },
};

/**
 * A finished repair analysed for the landlord: made by itself when the work is done. Shown to owners and to whoever
 * runs the place; the server answers nobody else.
 */
export function RepairAnalysisPanel({ requestId, finished, canAsk }: { requestId: string; finished: boolean; canAsk: boolean }) {
  const assistant = useAssistant();
  const analysis = useRepairAnalysis(requestId, finished);
  const again = useAnalyseRepair(requestId);
  const a = analysis.data;
  if (!finished || analysis.isPending || (!a && !(canAsk && assistant.data?.enabled))) return null;

  return (
    <section className="panel assessment" aria-labelledby="analysis-title">
      <div className="row spread">
        <h2 id="analysis-title">
          Repair analysis {a && <span className={`badge ${HEADLINE[a.headline].tone}`}>{HEADLINE[a.headline].text}</span>}
        </h2>
        {canAsk && assistant.data?.enabled && (
          <button className="button small" disabled={again.isPending} onClick={() => again.mutate()}>
            {again.isPending ? "Analysing…" : a ? "Analyse again" : "Analyse this repair"}
          </button>
        )}
      </div>
      {again.isError && <ErrorBox error={again.error} />}
      {analysis.isError && <ErrorBox error={analysis.error} />}
      {!a && !again.isPending && !analysis.isError && (
        <p className="muted small">Not analysed yet. New repairs are, by themselves, a minute or so after the work is finished.</p>
      )}
      {a && <Findings analysis={a} />}
    </section>
  );
}

function Findings({ analysis: a }: { analysis: RepairAnalysis }) {
  const photos = a.photos.verdict ? PHOTOS[a.photos.verdict] : null;
  return (
    <>
      {a.summary && <p>{a.summary}</p>}
      {a.advice && (
        <p className="notice">
          <strong>Advice:</strong> {a.advice}
        </p>
      )}
      <dl className="facts">
        <dt>Price</dt>
        <dd>
          <span className={`badge ${PRICE[a.price.verdict].tone}`}>{PRICE[a.price.verdict].text}</span>{" "}
          {a.price.billed != null && <strong>{money(a.price.billed, a.price.currency)}</strong>}
          <div className="muted small">
            {a.price.note}
            {a.price.estimateLow != null && a.price.estimateHigh != null && (
              <> First estimate: {money(a.price.estimateLow, a.price.currency ?? "USD")}–{money(a.price.estimateHigh, a.price.currency ?? "USD")}.</>
            )}
          </div>
        </dd>
        <dt>Photos</dt>
        <dd>
          {photos ? <span className={`badge ${photos.tone}`}>{photos.text}</span> : <span className="muted">Not compared</span>}{" "}
          {photos && (
            <span className="muted small">
              {a.photos.before} before · {a.photos.after} after
            </span>
          )}
          {a.photos.findings.length > 0 && a.photos.verdict !== "NO_PHOTOS" && (
            <ul className="small">
              {a.photos.findings.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
        </dd>
        <dt>Before this</dt>
        <dd>
          {a.history.count <= 1
            ? `The first ${label(a.trade).toLowerCase()} repair here in two years`
            : `${a.history.count} ${label(a.trade).toLowerCase()} repairs here in two years, ${money(a.history.spent, a.price.currency ?? "USD")} in all`}
        </dd>
        {a.hoursToFix != null && (
          <>
            <dt>Fixed in</dt>
            <dd>{a.hoursToFix < 48 ? `${a.hoursToFix} ${a.hoursToFix === 1 ? "hour" : "hours"}` : `${Math.floor(a.hoursToFix / 24)} days`}</dd>
          </>
        )}
        {a.ask && (
          <>
            <dt>You could ask</dt>
            <dd>“{a.ask}”</dd>
          </>
        )}
      </dl>
      <p className="muted small">
        {a.model ? "Written by the assistant to help you decide. It can be wrong; look at the photos yourself." : "Worked out from your records."} Analysed{" "}
        {dateTime(a.analysedAt)}.
      </p>
    </>
  );
}

/** On the home page of an owner, or of whoever runs the place: the latest repairs analysed. Nothing while there are none. */
export function RecentAnalyses() {
  const recent = useRepairAnalyses();
  if (!recent.data || recent.data.length === 0) return null;
  return (
    <section className="panel" aria-labelledby="recent-analyses-title">
      <h2 id="recent-analyses-title">Finished repairs, analysed</h2>
      <table>
        <tbody>
          {recent.data.map((a) => (
            <tr key={a.requestId}>
              <td>
                <Link to={`/maintenance/${a.requestId}`}>{a.title}</Link>
                {a.summary && <div className="muted small">{a.summary}</div>}
              </td>
              <td className="num">{a.price.billed != null ? money(a.price.billed, a.price.currency) : ""}</td>
              <td>
                <span className={`badge ${HEADLINE[a.headline].tone}`}>{HEADLINE[a.headline].text}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
