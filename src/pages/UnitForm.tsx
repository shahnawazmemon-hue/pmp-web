import { useState } from "react";
import { useSaveUnit } from "../api/edits";
import type { Unit } from "../api/types";
import { ErrorBox } from "../components/ui";
import { Field, MONEY, numberOrUndefined } from "../components/form";

/** Adds a unit, or changes {@code unit}: every field is sent, so a cleared field is cleared. */
export function UnitForm({ propertyId, unit, onDone }: { propertyId: string; unit?: Unit; onDone: () => void }) {
  const save = useSaveUnit(propertyId);
  const [label, setLabel] = useState(unit?.label ?? "");
  const [bedrooms, setBedrooms] = useState(unit?.bedrooms?.toString() ?? "");
  const [bathrooms, setBathrooms] = useState(unit?.bathrooms?.toString() ?? "");
  const [area, setArea] = useState(unit?.areaSqFt?.toString() ?? "");
  const [rent, setRent] = useState(unit?.marketRent?.toString() ?? "");
  const [offline, setOffline] = useState(unit?.offline ?? false);

  const beds = numberOrUndefined(bedrooms);
  const baths = numberOrUndefined(bathrooms);
  const sqft = numberOrUndefined(area);
  const valid =
    label.trim() !== "" &&
    (bedrooms === "" || (beds !== undefined && Number.isInteger(beds) && beds >= 0 && beds <= 50)) &&
    (bathrooms === "" || (baths !== undefined && baths >= 0 && baths <= 50)) &&
    (area === "" || (sqft !== undefined && Number.isInteger(sqft) && sqft >= 1)) &&
    (rent === "" || MONEY.test(rent));

  return (
    <form
      className="stack form inset"
      aria-label={unit ? `Change unit ${unit.label}` : "Add a unit"}
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        save.mutate(
          {
            unitId: unit?.id,
            unit: {
              label: label.trim(),
              bedrooms: beds,
              bathrooms: baths,
              areaSqFt: sqft,
              marketRent: rent || undefined,
              currency: rent ? (unit?.currency ?? "USD") : undefined,
              offline,
            },
          },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="row">
        <Field label="Unit">
          <input required maxLength={50} size={8} value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <Field label="Bedrooms">
          <input inputMode="numeric" size={4} value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
        </Field>
        <Field label="Bathrooms">
          <input inputMode="decimal" size={4} value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} />
        </Field>
        <Field label="Area (sq ft)">
          <input inputMode="numeric" size={6} value={area} onChange={(e) => setArea(e.target.value)} />
        </Field>
        <Field label="Market rent (USD)">
          <input inputMode="decimal" size={9} placeholder="1850.00" value={rent} onChange={(e) => setRent(e.target.value)} />
        </Field>
        <label className="check">
          <input type="checkbox" checked={offline} onChange={(e) => setOffline(e.target.checked)} /> Offline (not let)
        </label>
      </div>
      {save.isError && <ErrorBox error={save.error} />}
      <div className="row">
        <button className="button primary small" disabled={!valid || save.isPending}>
          {unit ? "Save unit" : "Add unit"}
        </button>
        <button type="button" className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
