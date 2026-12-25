import { useState } from "react";
import { useProperties, useSaveVendor } from "../api/edits";
import { useVendors } from "../api/queries";
import type { Trade, Vendor } from "../api/types";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading } from "../components/ui";
import { label } from "../lib/format";
import { TRADES } from "./VendorForm";

/** A homeowner's preferred pros: from the open market, or people they know. */
export function MyPros() {
  const { canManage } = useOrg();
  const vendors = useVendors();
  const save = useSaveVendor();
  const [adding, setAdding] = useState(false);
  const mine = (vendors.data ?? []).filter((v) => v.active);

  const remove = (v: Vendor) => {
    if (!window.confirm(`Remove ${v.name} from your pros?${v.marketplaceProviderId ? " They won't be offered your repairs any more." : ""}`)) return;
    save.mutate({
      vendorId: v.id,
      vendor: {
        name: v.name, trades: v.trades, email: v.email ?? undefined, phone: v.phone ?? undefined, userSubject: v.userSubject ?? undefined,
        baseLatitude: v.baseLatitude, baseLongitude: v.baseLongitude, serviceRadiusKm: v.serviceRadiusKm,
        licenseExpiresOn: v.licenseExpiresOn ?? undefined, insuranceExpiresOn: v.insuranceExpiresOn ?? undefined, active: false,
      },
    });
  };

  return (
    <section className="panel stack" aria-labelledby="my-pros-title">
      <div className="row spread">
        <h2 id="my-pros-title">My pros</h2>
        {canManage && !adding && (
          <button className="button small" onClick={() => setAdding(true)}>
            Add someone I know
          </button>
        )}
      </div>
      {adding && <AddKnown onDone={() => setAdding(false)} />}
      {vendors.isPending && <Loading what="your pros" />}
      {vendors.isError && <ErrorBox error={vendors.error} />}
      {vendors.data && mine.length === 0 && !adding && <Empty>None yet. Add people you trust, or pick from the open market below.</Empty>}
      {mine.length > 0 && (
        <table>
          <tbody>
            {mine.map((v) => (
              <tr key={v.id}>
                <td>
                  {v.name}
                  <div className="muted small">{v.trades.map(label).join(", ")}</div>
                </td>
                <td className="small">{v.userSubject ? "Gets jobs in the app" : v.phone ? <a href={`tel:${v.phone}`}>{v.phone}</a> : "You contact them"}</td>
                <td>{v.ratingCount > 0 ? `${v.rating} ★ (${v.ratingCount})` : ""}</td>
                <td className="actions-cell">
                  {canManage && (
                    <button className="button small" disabled={save.isPending} onClick={() => remove(v)}>
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {save.isError && <ErrorBox error={save.error} />}
    </section>
  );
}

function AddKnown({ onDone }: { onDone: () => void }) {
  const house = useProperties().data?.[0];
  const save = useSaveVendor();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [trade, setTrade] = useState<Trade>("GENERAL");
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!house) return;
        save.mutate(
          {
            vendor: {
              name: name.trim(), trades: [trade], phone: phone.trim() || undefined, email: email.trim() || undefined,
              baseLatitude: house.latitude, baseLongitude: house.longitude, serviceRadiusKm: 50,
            },
          },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="toolbar">
        <label className="field">
          <span>Name</span>
          <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Does</span>
          <select value={trade} onChange={(e) => setTrade(e.target.value as Trade)}>
            {TRADES.map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Phone</span>
          <input type="tel" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label className="field">
          <span>Email (optional)</span>
          <input type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      </div>
      <p className="muted small">You call them yourself. Ask to see their licence and insurance before they start: we haven't checked them.</p>
      {save.isError && <ErrorBox error={save.error} />}
      <div className="row">
        <button className="button small primary" disabled={save.isPending || !house || !name.trim()}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
