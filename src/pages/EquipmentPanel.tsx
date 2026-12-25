import { useRef, useState } from "react";
import {
  EQUIPMENT_KINDS,
  useEquipment,
  useEquipmentAction,
  useReadLabel,
  useSaveEquipment,
  type Equipment,
  type EquipmentInput,
} from "../api/batch3";
import { useAssistant } from "../api/assistant";
import { useUpload } from "../api/queries";
import { ErrorBox } from "../components/ui";
import { date, label, money } from "../lib/format";

const EMPTY: EquipmentInput = { kind: "WATER_HEATER" };

/** What's installed at the property: age, when to replace it, servicing. A label photo fills the form. */
export function EquipmentPanel({ propertyId, canEdit }: { propertyId: string; canEdit: boolean }) {
  const list = useEquipment(propertyId);
  const action = useEquipmentAction();
  const [form, setForm] = useState<{ id?: string; input: EquipmentInput }>();
  const year = new Date().getFullYear();
  const items = (list.data ?? []).filter((e) => !e.retiredOn);
  return (
    <section className="panel stack" aria-labelledby="equipment-title">
      <div className="row spread">
        <h2 id="equipment-title">Equipment</h2>
        {canEdit && !form && (
          <button className="button small" onClick={() => setForm({ input: EMPTY })}>
            Add equipment
          </button>
        )}
      </div>
      {list.error && <ErrorBox error={list.error} />}
      {form && <EquipmentForm propertyId={propertyId} start={form} onDone={() => setForm(undefined)} />}
      {items.length === 0 && !form && <p className="muted small">Nothing yet. Add the water heater, furnace and appliances to plan replacements.</p>}
      {items.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>What</th>
              <th>Age</th>
              <th>Replace by</th>
              <th>Next service</th>
              <th>Cost</th>
              {canEdit && <th />}
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={e.id}>
                <td>
                  {e.name ?? label(e.kind)}
                  <div className="muted small">{[e.brand, e.model].filter(Boolean).join(" ")}</div>
                </td>
                <td>{e.ageYears != null ? `${e.ageYears} yrs` : "—"}</td>
                <td>
                  {e.replaceBy ?? "—"}{" "}
                  {e.replaceBy != null && e.replaceBy <= year + 1 && <span className="badge warn">Soon</span>}
                </td>
                <td>{e.nextService ? date(e.nextService) : "—"}</td>
                <td>{e.replacementCost != null ? money(e.replacementCost, e.currency ?? "USD") : "—"}</td>
                {canEdit && (
                  <td className="actions-cell">
                    {e.serviceEveryMonths && (
                      <button className="button small" onClick={() => action.mutate({ id: e.id, action: "serviced" })}>
                        Serviced today
                      </button>
                    )}
                    <button className="button small" onClick={() => setForm({ id: e.id, input: toInput(e) })}>
                      Edit
                    </button>
                    <button className="button small" onClick={() => action.mutate({ id: e.id, action: "retire" })}>
                      Replaced
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {action.error && <ErrorBox error={action.error} />}
    </section>
  );
}

function toInput(e: Equipment): EquipmentInput {
  const { id: _id, propertyId: _p, retiredOn: _r, ageYears: _a, replaceBy: _b, nextService: _n, replacementCost, ...rest } = e;
  return { ...rest, replacementCost: replacementCost != null ? String(replacementCost) : null };
}

function EquipmentForm({ propertyId, start, onDone }: { propertyId: string; start: { id?: string; input: EquipmentInput }; onDone: () => void }) {
  const assistant = useAssistant();
  const save = useSaveEquipment(propertyId);
  const upload = useUpload("PROPERTY", propertyId, "PHOTO");
  const read = useReadLabel();
  const [v, setV] = useState<EquipmentInput>(start.input);
  const [notes, setNotes] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const set = (p: Partial<EquipmentInput>) => setV((x) => ({ ...x, ...p }));
  const num = (s: string) => (s.trim() === "" ? null : Number(s));

  const fromPhoto = async (f: File) => {
    const doc = await upload.mutateAsync(f);
    const d = await read.mutateAsync(doc.id);
    setV((x) => ({
      ...x,
      kind: d.kind,
      brand: d.brand ?? x.brand,
      model: d.model ?? x.model,
      serial: d.serial ?? x.serial,
      madeYear: d.madeYear ?? x.madeYear,
      photoId: doc.id,
    }));
    setNotes([...(d.capacity ? [`Capacity: ${d.capacity}`] : []), ...d.notes]);
  };

  return (
    <div className="stack">
      {assistant.data?.enabled && (
        <div className="row">
          <button className="button small" disabled={upload.isPending || read.isPending} onClick={() => file.current?.click()}>
            {upload.isPending || read.isPending ? "Reading the label…" : "Fill from a label photo"}
          </button>
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            aria-label="Label photo"
            onChange={(e) => e.target.files?.[0] && void fromPhoto(e.target.files[0]).catch(() => undefined)}
          />
          <span className="muted small">Check what it read before saving.</span>
        </div>
      )}
      {(upload.error || read.error) && <ErrorBox error={upload.error ?? read.error} />}
      {notes.length > 0 && (
        <ul className="small">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <div className="grid two">
        <label>
          What it is
          <select value={v.kind} onChange={(e) => set({ kind: e.target.value as EquipmentInput["kind"] })}>
            {EQUIPMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Name (optional)
          <input value={v.name ?? ""} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label>
          Brand
          <input value={v.brand ?? ""} onChange={(e) => set({ brand: e.target.value })} />
        </label>
        <label>
          Model
          <input value={v.model ?? ""} onChange={(e) => set({ model: e.target.value })} />
        </label>
        <label>
          Serial
          <input value={v.serial ?? ""} onChange={(e) => set({ serial: e.target.value })} />
        </label>
        <label>
          Year made
          <input inputMode="numeric" value={v.madeYear ?? ""} onChange={(e) => set({ madeYear: num(e.target.value) })} />
        </label>
        <label>
          Installed on
          <input type="date" value={v.installedOn ?? ""} onChange={(e) => set({ installedOn: e.target.value || null })} />
        </label>
        <label>
          Life in years (blank: typical)
          <input inputMode="numeric" value={v.lifeYears ?? ""} onChange={(e) => set({ lifeYears: num(e.target.value) })} />
        </label>
        <label>
          Service every N months (blank: typical)
          <input inputMode="numeric" value={v.serviceEveryMonths ?? ""} onChange={(e) => set({ serviceEveryMonths: num(e.target.value) })} />
        </label>
        <label>
          Last serviced
          <input type="date" value={v.lastServicedOn ?? ""} onChange={(e) => set({ lastServicedOn: e.target.value || null })} />
        </label>
        <label>
          Replacement cost
          <input inputMode="decimal" value={v.replacementCost ?? ""} onChange={(e) => set({ replacementCost: e.target.value || null })} />
        </label>
      </div>
      <div className="row">
        <button
          className="button primary small"
          disabled={save.isPending}
          onClick={() => save.mutate({ id: start.id, input: v }, { onSuccess: onDone })}
        >
          Save
        </button>
        <button className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
      {save.error && <ErrorBox error={save.error} />}
    </div>
  );
}
