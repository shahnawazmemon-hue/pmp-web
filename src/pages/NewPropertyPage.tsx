import { useState } from "react";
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
  const valid = line1.trim() && city.trim() && /^[A-Za-z]{2}$/.test(countryCode) && positionOk && !duplicate;
  const address = {
    line1: line1.trim(),
    city: city.trim(),
    region: region.trim() || undefined,
    postalCode: postalCode.trim() || undefined,
    countryCode: countryCode.toUpperCase(),
  };

  return (
    <>
      <PageHeader title="Add a property" subtitle="A building or a house. Units can be added and changed later." />
      <form
        className="panel stack form"
        onSubmit={(e) => {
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
        <h2>Address</h2>
        <Field label="Street address">
          <input required maxLength={200} value={line1} onChange={(e) => setLine1(e.target.value)} />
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

        <h2>Location</h2>
        <p className="muted small">
          Vendors are matched by distance from here, on-site check-in is checked against it, and the public listing
          shows it on the map. Leave both empty to have the address looked up when the property is added.{" "}
          <MapLink address={[line1, city, region, postalCode, countryCode].filter(Boolean).join(", ")} />
        </p>
        <div className="row">
          <button
            type="button"
            className="button small"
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
          {geocode.data && <span className="muted small">Found: {geocode.data.displayName}</span>}
          {geocode.isError && (
            <span className="owed small">
              {geocode.error instanceof ApiError && geocode.error.status === 404
                ? "The address was not found; check it, or enter the position."
                : "The map lookup is not available right now; enter the position."}
            </span>
          )}
        </div>
        <div className="row">
          <Field label="Latitude" hint="−90 to 90, e.g. 41.8789">
            <input inputMode="decimal" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
          </Field>
          <Field label="Longitude" hint="−180 to 180, e.g. −87.6359">
            <input inputMode="decimal" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
          </Field>
          <Field label="Time zone" hint="Rent falls due at midnight here">
            <select value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
              {timeZones().map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </Field>
        </div>

        <h2>Units</h2>
        <Field label="Unit labels" hint="One per line or separated by commas, e.g. 1A, 1B, 2A. Left empty: one unit, “Main”.">
          <textarea rows={3} value={units} onChange={(e) => setUnits(e.target.value)} />
        </Field>
        {duplicate && <p className="owed small">“{duplicate}” is there twice.</p>}

        {create.isError && <ErrorBox error={create.error} />}
        <div className="row">
          <button className="button primary" disabled={!valid || create.isPending}>
            {create.isPending ? "Adding…" : "Add property"}
          </button>
          <button type="button" className="button" onClick={() => navigate(-1)}>
            Cancel
          </button>
        </div>
      </form>
    </>
  );
}
