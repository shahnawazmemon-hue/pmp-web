import { useState } from "react";
import { Link } from "react-router";
import { useAddPro, usePros } from "../api/house";
import { useOrg } from "../org/OrgProvider";
import { MyPros } from "./MyPros";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { label } from "../lib/format";

const TRADES = ["PLUMBING", "ELECTRICAL", "HVAC", "APPLIANCE", "CARPENTRY", "PAINTING", "ROOFING", "PEST_CONTROL",
  "LOCKSMITH", "CLEANING", "LANDSCAPING", "GENERAL"];

/**
 * The homeowner's own pros, and the open market: verified marketplace providers who work near the house, nearest
 * first. Adding one makes them your own.
 */
export function ProsPage() {
  const { canManage } = useOrg();
  const [trade, setTrade] = useState("PLUMBING");
  const pros = usePros(trade);
  const add = useAddPro();
  return (
    <>
      <PageHeader
        title="Repair pros"
        subtitle="The ones you trust, and checked pros near your house. For each repair, you choose who comes."
        actions={
          <Link className="button primary" to="/maintenance?report=1">
            Report a repair
          </Link>
        }
      />
      <MyPros />
      <section className="panel">
        <h2>Open market</h2>
        <label>
          Trade{" "}
          <select value={trade} onChange={(e) => setTrade(e.target.value)}>
            {TRADES.map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
        {pros.isPending && <Loading what="pros nearby" />}
        {pros.isError && <ErrorBox error={pros.error} />}
        {pros.data && pros.data.length === 0 && <Empty>No verified {label(trade).toLowerCase()} pros work near you yet.</Empty>}
        {pros.data && pros.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Pro</th>
                <th>Distance</th>
                <th>Rating</th>
                <th>Checked</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pros.data.map((p) => (
                <tr key={p.providerId}>
                  <td>
                    {p.businessName}
                    <div className="muted small">{p.trades.map(label).join(", ")}</div>
                  </td>
                  <td>{p.distanceKm.toFixed(1)} km</td>
                  <td>{p.rating != null && p.ratingCount > 0 ? `${p.rating.toFixed(1)} (${p.ratingCount})` : <span className="muted">New</span>}</td>
                  <td className="small">
                    {p.licensed ? "Licensed" : "Licence not on file"} · {p.insured ? "insured" : "insurance not on file"}
                  </td>
                  <td>
                    {p.vendorId ? (
                      <span className="badge good">Yours</span>
                    ) : (
                      canManage && (
                        <button className="button small" disabled={add.isPending} onClick={() => add.mutate(p.providerId)}>
                          Add to my pros
                        </button>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {add.isError && <ErrorBox error={add.error} />}
      </section>
    </>
  );
}
