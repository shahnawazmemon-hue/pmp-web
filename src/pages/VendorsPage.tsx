import { useState } from "react";
import { useVendors } from "../api/queries";
import { useOrg } from "../org/OrgProvider";
import { VendorForm } from "./VendorForm";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { date, label, today } from "../lib/format";

export function VendorsPage() {
  const vendors = useVendors();
  const now = today();
  const { canManage } = useOrg();
  // "new" while adding, a vendor's id while changing one
  const [editing, setEditing] = useState<string | null>(null);
  const current = vendors.data?.find((v) => v.id === editing);
  return (
    <>
      <PageHeader
        title="Vendors"
        subtitle="Who can be sent to a job. A lapsed licence or insurance keeps a vendor out of matches."
        actions={
          canManage &&
          editing === null && (
            <button className="button primary" onClick={() => setEditing("new")}>
              Add vendor
            </button>
          )
        }
      />
      {editing === "new" && <VendorForm onDone={() => setEditing(null)} />}
      {current && <VendorForm key={current.id} vendor={current} onDone={() => setEditing(null)} />}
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
                {canManage && <th />}
              </tr>
            </thead>
            <tbody>
              {vendors.data.map((v) => (
                <tr key={v.id} className={v.active ? "" : "muted"}>
                  <td>
                    {v.name}
                    {!v.active && <span className="badge neutral">Takes no jobs</span>}
                    <div className="muted small">{[v.email, v.phone].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td>{v.trades.map(label).join(", ")}</td>
                  <td className={v.licenseExpiresOn < now ? "owed" : ""}>{date(v.licenseExpiresOn)}</td>
                  <td className={v.insuranceExpiresOn < now ? "owed" : ""}>{date(v.insuranceExpiresOn)}</td>
                  <td>{v.rating !== null ? `${v.rating} ★ (${v.ratingCount})` : "—"}</td>
                  <td>{v.userSubject ? "Signs in" : <span className="muted">Paid by hand</span>}</td>
                  {canManage && (
                    <td className="actions-cell">
                      <button className="button small" disabled={editing !== null} onClick={() => setEditing(v.id)}>
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
