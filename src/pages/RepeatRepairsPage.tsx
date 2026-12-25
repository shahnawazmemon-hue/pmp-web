import { Link } from "react-router";
import { useRepeatRepairs } from "../api/batch5";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { date, label, money } from "../lib/format";

/** The same thing repaired again and again: repair once more, or fix the cause or replace it? */
export function RepeatRepairsPage() {
  const list = useRepeatRepairs();
  return (
    <>
      <PageHeader title="Repeat repairs" subtitle="Three or more of a kind at the same place in a year. You decide what to do." />
      {list.isPending && <Loading />}
      {list.error && <ErrorBox error={list.error} />}
      {list.data && list.data.length === 0 && <Empty>Nothing keeps coming back.</Empty>}
      <div className="stack">
        {list.data?.map((r) => (
          <section key={`${r.propertyId}-${r.unitId}-${r.category}`} className="panel stack" aria-label={r.place}>
            <div className="row spread">
              <div>
                <strong>{r.place}</strong> · {r.problem}
                <div className="muted small">
                  {r.count} {label(r.category).toLowerCase()} repairs in a year{r.spent > 0 ? `, ${money(r.spent, r.currency)} so far` : ""}
                </div>
              </div>
              {r.replaceLow != null && r.replaceHigh != null && (
                <span className="badge warn">
                  Replace: {money(r.replaceLow, r.currency)}–{money(r.replaceHigh, r.currency)}
                </span>
              )}
            </div>
            <p>{r.advice}</p>
            <ul className="small">
              {r.repairs.map((x) => (
                <li key={x.id}>
                  <Link to={`/maintenance/${x.id}`}>{x.title}</Link> · {date(x.reportedAt)}
                  {x.billed != null && ` · ${money(x.billed, r.currency)}`}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
