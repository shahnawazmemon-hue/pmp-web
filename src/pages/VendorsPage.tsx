import { useVendors } from "../api/queries";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { date, label, today } from "../lib/format";

export function VendorsPage() {
  const vendors = useVendors();
  const now = today();
  return (
    <>
      <PageHeader title="Vendors" subtitle="Who can be sent to a job. A lapsed licence or insurance keeps a vendor out of matches." />
      {vendors.isPending && <Loading what="vendors" />}
      {vendors.isError && <ErrorBox error={vendors.error} />}
      {vendors.data && vendors.data.length === 0 && <Empty>No vendors yet.</Empty>}
      {vendors.data && vendors.data.length > 0 && (
        <section className="panel">
          <table>
            <thead>
              <tr>
                <th>Vendor</th>
                <th>Trades</th>
                <th>Licence</th>
                <th>Insurance</th>
                <th>Rating</th>
                <th>App</th>
              </tr>
            </thead>
            <tbody>
              {vendors.data.map((v) => (
                <tr key={v.id}>
                  <td>
                    {v.name}
                    <div className="muted small">{[v.email, v.phone].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td>{v.trades.map(label).join(", ")}</td>
                  <td className={v.licenseExpiresOn < now ? "owed" : ""}>{date(v.licenseExpiresOn)}</td>
                  <td className={v.insuranceExpiresOn < now ? "owed" : ""}>{date(v.insuranceExpiresOn)}</td>
                  <td>{v.rating !== null ? `${v.rating} ★ (${v.ratingCount})` : "—"}</td>
                  <td>{v.userSubject ? "Signs in" : <span className="muted">Paid by hand</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
