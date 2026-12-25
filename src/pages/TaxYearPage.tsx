import { useState } from "react";
import { useTaxChecklist } from "../api/batch4";
import { useApi } from "../api/ApiProvider";
import { TAX_TAGS, categoryLabel, tagLabel, useTaxYear } from "../api/house";
import { Empty, ErrorBox, Loading, PageHeader, Stat, saveFile } from "../components/ui";
import { date, money } from "../lib/format";
import { years } from "./HouseCostsPage";

/**
 * What may count for tax in a year, gathered with its receipts for the homeowner's accountant. It
 * doesn't decide what is deductible: the accountant does.
 */
export function TaxYearPage() {
  const api = useApi();
  const [year, setYear] = useState(new Date().getFullYear());
  const tax = useTaxYear(year);
  const [error, setError] = useState<unknown>();
  const t = tax.data;

  const checklist = useTaxChecklist(year);

  async function download(what: "csv" | "pack" = "csv") {
    setError(undefined);
    try {
      const { blob, filename } = await api.download(`/v1/house/tax-years/${year}/${what}`);
      saveFile(blob, filename);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <>
      <PageHeader
        title="Tax year"
        subtitle="What may count for tax, with receipts, for your accountant. They decide what you can claim."
        actions={
          <>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
              {years().map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>{" "}
            <button className="button" onClick={() => void download("csv")}>
              Download for my accountant (CSV)
            </button>{" "}
            <button className="button primary" onClick={() => void download("pack")}>
              Tax-time pack (zip with receipts)
            </button>
          </>
        }
      />
      {error != null && <ErrorBox error={error} />}
      {tax.isPending && <Loading what="the tax year" />}
      {tax.isError && <ErrorBox error={tax.error} />}
      {checklist.data && checklist.data.checklist.length > 0 && (
        <section className="panel" aria-labelledby="checklist-title">
          <h2 id="checklist-title">Before you send it</h2>
          <ul>
            {checklist.data.checklist.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}
      {t && (
        <>
          <section className="stats">
            {TAX_TAGS.filter((x) => t.byTag[x.value] != null).map((x) => (
              <Stat key={x.value} label={x.label} value={money(t.byTag[x.value], t.currency)} />
            ))}
            <Stat label="Improvements to date" value={money(t.improvementsToDate, t.currency)} hint="Adds to the home's cost basis" />
          </section>
          <section className="panel">
            {t.items.length === 0 ? (
              <Empty>Nothing marked as counting for tax in {year}. Mark bills from House costs.</Empty>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Kind</th>
                    <th>Paid to</th>
                    <th className="num">Amount</th>
                    <th className="num">Counts</th>
                    <th>As</th>
                    <th>Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {t.items.map((c) => (
                    <tr key={c.id}>
                      <td>{date(c.paidOn ?? c.billDate)}</td>
                      <td>{categoryLabel(c.category)}</td>
                      <td>{c.payee}</td>
                      <td className="num">{money(c.amount.amount, c.amount.currency)}</td>
                      <td className="num">{money(c.taxAmount ?? c.amount.amount, c.amount.currency)}</td>
                      <td>{c.taxTag && tagLabel(c.taxTag)}</td>
                      <td>{c.documentId ? "Kept" : <span className="muted small">None</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </>
  );
}
