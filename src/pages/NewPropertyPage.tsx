import { Fragment, useState } from "react";
import { useNavigate } from "react-router";
import { useCreateProperty } from "../api/edits";
import { useGeocode } from "../api/listings";
import { ApiError } from "../api/client";
import { ErrorBox, PageHeader } from "../components/ui";
import { Field, MapLink, numberOrUndefined, timeZones } from "../components/form";

/** A new property: its address, where it is (for matching vendors), its time zone and its units. */
export function NewPropertyPage() {
  const navigate = useNavigate();
  const create = useCreateProperty();
  const geocode = useGeocode();
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [countryCode, setCountryCode] = useState("US");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [timeZone, setTimeZone] = useState(() => timeZones()[0] ?? "UTC");
  const [units, setUnits] = useState("");
  const [step, setStep] = useState(0);

  const lat = numberOrUndefined(latitude);
  const lng = numberOrUndefined(longitude);
  const unitLabels = units
    .split(/[\n,]/)
    .map((u) => u.trim())
    .filter(Boolean);
  const duplicate = unitLabels.find((u, i) => unitLabels.findIndex((v) => v.toLowerCase() === u.toLowerCase()) !== i);
  // Both left empty: the API looks the address up on the map when the property is added
  const noPosition = latitude.trim() === "" && longitude.trim() === "";
  const positionOk =
    noPosition ||
    (lat !== undefined && lat >= -90 && lat <= 90 && lng !== undefined && lng >= -180 && lng <= 180);
  const addressOk = !!line1.trim() && !!city.trim() && /^[A-Za-z]{2}$/.test(countryCode) && positionOk;
  const valid = addressOk && !duplicate;
  const address = {
    line1: line1.trim(),
    city: city.trim(),
    region: region.trim() || undefined,
    postalCode: postalCode.trim() || undefined,
    countryCode: countryCode.toUpperCase(),
  };

  const STEPS = ["Address", "Units", "Review"];
  const next = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (step === 0 && addressOk) setStep(1);
    else if (step === 1 && !duplicate) setStep(2);
  };

  return (
    <>
      <PageHeader title="Add a property" subtitle="Three short steps. You can change anything later." />
      <ol className="steps" aria-label="Steps">
        {STEPS.map((name, i) => (
          <Fragment key={name}>
            {i > 0 && <li className={i <= step ? "bar done" : "bar"} aria-hidden />}
            <li className={i < step ? "done" : i === step ? "current" : undefined} aria-current={i === step ? "step" : undefined}>
              <span className="n">{i < step ? "✓" : i + 1}</span>
              <span>{name}</span>
            </li>
          </Fragment>
        ))}
      </ol>
      <form
        className="panel stack form"
        onSubmit={(e) => {
          if (step < 2) return next(e);
          e.preventDefault();
          if (!valid) return;
          create.mutate(
            {
              ...address,
              latitude: noPosition ? undefined : lat,
              longitude: noPosition ? undefined : lng,
              timeZone,
              units: unitLabels,
            },
            { onSuccess: (p) => navigate(`/properties/${p.id}`) },
          );
        }}
      >
        {step === 0 && (
          <>
            <h2>Where is it?</h2>
            <Field label="Street address">
              <input required maxLength={200} value={line1} onChange={(e) => setLine1(e.target.value)} autoFocus />
            </Field>
            <div className="row">
              <Field label="City">
                <input required maxLength={100} value={city} onChange={(e) => setCity(e.target.value)} />
              </Field>
              <Field label="State or region">
                <input maxLength={100} value={region} onChange={(e) => setRegion(e.target.value)} />
              </Field>
              <Field label="Postal code">
                <input maxLength={20} value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
              </Field>
              <Field label="Country" hint="Two letters, e.g. US">
                <input required maxLength={2} size={3} value={countryCode} onChange={(e) => setCountryCode(e.target.value)} />
              </Field>
            </div>
            <div className="callout">
              <span>
                The position matches vendors by distance, checks on-site check-in and places the public listing on the map.
                Find it from the address, or leave it empty and it is looked up when the property is added.{" "}
                <MapLink address={[line1, city, region, postalCode, countryCode].filter(Boolean).join(", ")} />
              </span>
            </div>
            <div className="row">
              <button
                type="button"
                className="button"
                disabled={!line1.trim() || !city.trim() || !/^[A-Za-z]{2}$/.test(countryCode) || geocode.isPending}
                onClick={() =>
                  geocode.mutate(address, {
                    onSuccess: (p) => {
                      setLatitude(p.latitude.toFixed(6));
                      setLongitude(p.longitude.toFixed(6));
                    },
                  })
                }
              >
                {geocode.isPending ? "Looking up…" : "Find on the map"}
              </button>
              {geocode.data && <span className="small" style={{ color: "var(--good)" }}>✓ Found: {geocode.data.displayName}</span>}
              {geocode.isError && (
                <span className="field-error">
                  {geocode.error instanceof ApiError && geocode.error.status === 404
                    ? "The address was not found; check it, or enter the position."
                    : "The map lookup is not available right now; enter the position."}
                </span>
              )}
            </div>
            <div className="row">
              <Field label="Latitude" hint="−90 to 90, e.g. 41.8789">
                <input inputMode="decimal" value={latitude} aria-invalid={!positionOk} onChange={(e) => setLatitude(e.target.value)} />
              </Field>
              <Field label="Longitude" hint="−180 to 180, e.g. −87.6359">
                <input inputMode="decimal" value={longitude} aria-invalid={!positionOk} onChange={(e) => setLongitude(e.target.value)} />
              </Field>
              <Field label="Time zone" hint="Rent falls due at midnight here">
                <select value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
                  {timeZones().map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </Field>
            </div>
            {!positionOk && <p className="field-error">Enter both latitude and longitude in range, or leave both empty.</p>}
          </>
        )}

        {step === 1 && (
          <>
            <h2>Units at {line1.trim() || "this address"}</h2>
            <Field label="Unit labels" hint="One per line or separated by commas, e.g. 1A, 1B, 2A. Left empty: one unit, “Main”, for a house.">
              <textarea rows={4} value={units} aria-invalid={!!duplicate} onChange={(e) => setUnits(e.target.value)} autoFocus />
            </Field>
            {duplicate && <p className="field-error">“{duplicate}” is there twice.</p>}
            <p className="muted small">Bedrooms, rent and the public listing are set on each unit after the property is added.</p>
          </>
        )}

        {step === 2 && (
          <>
            <h2>Check and add</h2>
            <dl className="review">
              <dt>Address</dt>
              <dd>{[line1, city, region, postalCode, countryCode.toUpperCase()].map((x) => x.trim()).filter(Boolean).join(", ")}</dd>
              <dt>Position</dt>
              <dd>{noPosition ? "Looked up from the address" : `${lat}, ${lng}`}</dd>
              <dt>Time zone</dt>
              <dd>{timeZone}</dd>
              <dt>Units</dt>
              <dd>{unitLabels.length ? unitLabels.join(", ") : "One unit, “Main”"}</dd>
            </dl>
          </>
        )}

        {create.isError && <ErrorBox error={create.error} />}
        <div className="form-footer">
          <span className="muted small">
            Step {step + 1} of {STEPS.length}
          </span>
          <span className="spacer" />
          {step === 0 ? (
            <button type="button" className="button" onClick={() => navigate(-1)}>
              Cancel
            </button>
          ) : (
            <button type="button" className="button" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          {step < 2 ? (
            <button className="button primary" disabled={step === 0 ? !addressOk : !!duplicate}>
              Continue
            </button>
          ) : (
            <button className="button primary" disabled={!valid || create.isPending}>
              {create.isPending ? "Adding…" : "Add property"}
            </button>
          )}
        </div>
      </form>
    </>
  );
}
