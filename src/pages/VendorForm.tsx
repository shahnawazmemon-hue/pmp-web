import { useState } from "react";
import { useProperties, useSaveVendor } from "../api/edits";
import type { Trade, Vendor } from "../api/types";
import { ErrorBox } from "../components/ui";
import { Field, MemberSelect, numberOrUndefined } from "../components/form";
import { label } from "../lib/format";

export const TRADES: Trade[] = [
  "PLUMBING", "ELECTRICAL", "HVAC", "APPLIANCE", "CARPENTRY", "PAINTING", "ROOFING",
  "PEST_CONTROL", "LOCKSMITH", "CLEANING", "LANDSCAPING", "GENERAL",
];

/**
 * Registers a vendor, or changes {@code vendor}. A vendor with an account (someone in the
 * organization) gets jobs in the app and is paid out; without one, staff handle them by hand.
 */
export function VendorForm({ vendor, onDone }: { vendor?: Vendor; onDone: () => void }) {
  const save = useSaveVendor();
  const properties = useProperties();
  const [name, setName] = useState(vendor?.name ?? "");
  const [trades, setTrades] = useState<Trade[]>(vendor?.trades ?? []);
  const [email, setEmail] = useState(vendor?.email ?? "");
  const [phone, setPhone] = useState(vendor?.phone ?? "");
  const [account, setAccount] = useState(vendor?.userSubject ?? "");
  const [latitude, setLatitude] = useState(vendor?.baseLatitude?.toString() ?? "");
  const [longitude, setLongitude] = useState(vendor?.baseLongitude?.toString() ?? "");
  const [radius, setRadius] = useState(vendor?.serviceRadiusKm?.toString() ?? "25");
  const [license, setLicense] = useState(vendor?.licenseExpiresOn ?? "");
  const [insurance, setInsurance] = useState(vendor?.insuranceExpiresOn ?? "");
  const [active, setActive] = useState(vendor?.active ?? true);

  const lat = numberOrUndefined(latitude);
  const lng = numberOrUndefined(longitude);
  const km = numberOrUndefined(radius);
  const valid =
    name.trim() !== "" &&
    trades.length > 0 &&
    lat !== undefined && Math.abs(lat) <= 90 &&
    lng !== undefined && Math.abs(lng) <= 180 &&
    km !== undefined && km > 0 && km <= 500 &&
    license !== "" &&
    insurance !== "";

  return (
    <form
      className="panel stack form"
      aria-label={vendor ? `Change ${vendor.name}` : "Add a vendor"}
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || lat === undefined || lng === undefined || km === undefined) return;
        save.mutate(
          {
            vendorId: vendor?.id,
            vendor: {
              name: name.trim(),
              trades,
              email: email.trim() || undefined,
              phone: phone.trim() || undefined,
              userSubject: account || undefined,
              baseLatitude: lat,
              baseLongitude: lng,
              serviceRadiusKm: km,
              licenseExpiresOn: license,
              insuranceExpiresOn: insurance,
              active: vendor ? active : undefined,
            },
          },
          { onSuccess: onDone },
        );
      }}
    >
      <h2>{vendor ? `Change ${vendor.name}` : "Add a vendor"}</h2>
      <div className="row">
        <Field label="Name">
          <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Phone">
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>

      <fieldset className="checks">
        <legend>Trades</legend>
        {TRADES.map((t) => (
          <label key={t} className="check">
            <input
              type="checkbox"
              checked={trades.includes(t)}
              onChange={(e) => setTrades(e.target.checked ? [...trades, t] : trades.filter((x) => x !== t))}
            />{" "}
            {label(t)}
          </label>
        ))}
      </fieldset>

      <div className="row">
        <Field label="Signs in as" hint="Gets jobs in the app and is paid out. Invite them on the Team page first.">
          <MemberSelect label="Signs in as" value={account} allowNone="Nobody: handled by hand" onChange={(m) => setAccount(m?.subject ?? "")} />
        </Field>
      </div>

      <div className="row">
        <Field label="Base latitude">
          <input required inputMode="decimal" size={10} value={latitude} onChange={(e) => setLatitude(e.target.value)} />
        </Field>
        <Field label="Base longitude">
          <input required inputMode="decimal" size={10} value={longitude} onChange={(e) => setLongitude(e.target.value)} />
        </Field>
        <Field label="Works within (km)">
          <input required inputMode="decimal" size={5} value={radius} onChange={(e) => setRadius(e.target.value)} />
        </Field>
        {(properties.data ?? []).length > 0 && (
          <Field label="Or near a property">
            <select
              value=""
              onChange={(e) => {
                const p = properties.data?.find((x) => x.id === e.target.value);
                if (p) {
                  setLatitude(String(p.latitude));
                  setLongitude(String(p.longitude));
                }
              }}
            >
              <option value="">Use a property's location…</option>
              {properties.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.line1}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      <div className="row">
        <Field label="Licence valid until" hint="Past this date, no new jobs">
          <input type="date" required value={license} onChange={(e) => setLicense(e.target.value)} />
        </Field>
        <Field label="Insurance valid until" hint="Past this date, no new jobs">
          <input type="date" required value={insurance} onChange={(e) => setInsurance(e.target.value)} />
        </Field>
        {vendor && (
          <label className="check">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Takes jobs
          </label>
        )}
      </div>

      {save.isError && <ErrorBox error={save.error} />}
      <div className="row">
        <button className="button primary" disabled={!valid || save.isPending}>
          {vendor ? "Save vendor" : "Add vendor"}
        </button>
        <button type="button" className="button" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
