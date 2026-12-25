import { useState } from "react";
import { useSaveUnit } from "../api/edits";
import type { Unit } from "../api/types";
import { ErrorBox } from "../components/ui";
import { useAssistant } from "../api/assistant";
import { useSuggestRent } from "../api/aiTools";
import { money } from "../lib/format";
import { Field, MONEY, numberOrUndefined } from "../components/form";

/** Adds a unit, or changes {@code unit}: every field is sent, so a cleared field is cleared. */
export function UnitForm({ propertyId, unit, onDone }: { propertyId: string; unit?: Unit; onDone: () => void }) {
  const save = useSaveUnit(propertyId);
  const assistant = useAssistant();
  const suggest = useSuggestRent();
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
        {assistant.data?.enabled && (
          <button
            type="button"
            className="button small"
            disabled={suggest.isPending}
            onClick={() => suggest.mutate({ propertyId, unitId: unit?.id })}
          >
            {suggest.isPending ? "Looking nearby…" : "Suggest a rent"}
          </button>
        )}
        <label className="check">
          <input type="checkbox" checked={offline} onChange={(e) => setOffline(e.target.checked)} /> Offline (not let)
        </label>
      </div>
      {suggest.isError && <ErrorBox error={suggest.error} />}
      {suggest.data && (
        <div className="notice info small" role="status">
          {suggest.data.suggested != null && (
            <p>
              <strong>Suggested {money(suggest.data.suggested, suggest.data.currency)}</strong> a month (most nearby:{" "}
              {money(suggest.data.low!, suggest.data.currency)} to {money(suggest.data.high!, suggest.data.currency)}).{" "}
              <button type="button" className="button small" onClick={() => setRent(String(suggest.data!.suggested))}>
                Use it
              </button>
            </p>
          )}
          <p>{suggest.data.explanation}</p>
          {suggest.data.comparables.length > 0 && (
            <details>
              <summary>The {suggest.data.comparables.length} listings compared</summary>
              <ul>
                {suggest.data.comparables.map((c) => (
                  <li key={c.unitId}>
                    {c.title}: {c.bedrooms ?? "?"} bd{c.areaSqFt ? `, ${c.areaSqFt} sq ft` : ""},{" "}
                    {money(c.askingRent, suggest.data!.currency)}, {c.distanceKm.toFixed(1)} km
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="muted">A suggestion from public listings: you set the rent.</p>
        </div>
      )}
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
