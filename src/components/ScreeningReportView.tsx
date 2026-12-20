import type { ScreeningReport } from "../api/screening";
import { date, dateTime, money } from "../lib/format";

/**
 * A screening service's report, the same for the manager and the applicant. Facts only: the platform
 * gives no verdict, and convictions are shown with their date and outcome so they can be weighed.
 */
export function ScreeningReportView({ report: r }: { report: ScreeningReport }) {
  return (
    <div className="screening-report">
      {r.sample && (
        <p className="notice warn">
          Sample report from the test screening service: nothing was pulled, and none of it is about a real person.
        </p>
      )}
      <p className="muted small">
        {r.applicantName} · reported {dateTime(r.completedAt)} · reference {r.providerRef}
      </p>

      {r.identity && (
        <section>
          <h4>Identity {r.identity.verified ? <span className="badge good">Checks out</span> : <span className="badge bad">Does not check out</span>}</h4>
          <ul>
            {r.identity.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      {r.credit && (
        <section>
          <h4>
            Credit{" "}
            {r.credit.score != null ? (
              <span className="badge info">
                {r.credit.score} {r.credit.scoreModel ? `(${r.credit.scoreModel})` : ""}
              </span>
            ) : (
              <span className="badge neutral">No score</span>
            )}
          </h4>
          {r.credit.note && <p>{r.credit.note}</p>}
          <dl className="prospect-detail">
            <dt>Open accounts</dt>
            <dd>{r.credit.openAccounts}</dd>
            <dt>In collections</dt>
            <dd>
              {r.credit.collections}
              {r.credit.collections > 0 && ` (${money(r.credit.collectionsOwed.amount, r.credit.collectionsOwed.currency)} owed)`}
            </dd>
            <dt>Late payments, 24 months</dt>
            <dd>{r.credit.latePayments24Months}</dd>
            <dt>Bankruptcies</dt>
            <dd>{r.credit.bankruptcies}</dd>
            <dt>Monthly debt payments</dt>
            <dd>{money(r.credit.monthlyDebt.amount, r.credit.monthlyDebt.currency)}</dd>
          </dl>
          {r.credit.factors.length > 0 && (
            <>
              <p className="small">What most affects the score:</p>
              <ul>
                {r.credit.factors.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {r.evictions && (
        <section>
          <h4>Evictions {r.evictions.length === 0 && <span className="badge good">None found</span>}</h4>
          {r.evictions.map((e) => (
            <p key={e.filedOn + e.court}>
              Filed {date(e.filedOn)} by {e.plaintiff}, {e.court}
              {e.amount ? `, ${money(e.amount.amount, e.amount.currency)}` : ""}. {e.outcome}.
            </p>
          ))}
        </section>
      )}

      {r.criminal && (
        <section>
          <h4>Criminal convictions {r.criminal.length === 0 && <span className="badge good">None found</span>}</h4>
          {r.criminal.map((c) => (
            <p key={c.offenseOn + c.offense}>
              {c.offense} ({c.severity.toLowerCase()}), {c.jurisdiction}, {date(c.offenseOn)}. {c.disposition}.
            </p>
          ))}
          {r.criminal.length > 0 && (
            <p className="muted small">
              Weigh how long ago, how serious, and whether it bears on the tenancy. Turning everyone with any record away
              can break fair housing rules.
            </p>
          )}
        </section>
      )}

      <p className="muted small">Screening service: {r.providerContact}</p>
    </div>
  );
}
