import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { attachFile, type LeaseDraft } from "../api/assistant";
import { useApi } from "../api/ApiProvider";
import { useCreateLease, useMembers, useProperties } from "../api/edits";
import { useOccupancy } from "../api/queries";
import type { PartyRole } from "../api/types";
import { ErrorBox, PageHeader } from "../components/ui";
import { Field, MemberSelect, MONEY } from "../components/form";
import { isoDate, label } from "../lib/format";
import { FillFromLease } from "./FillFromLease";

interface PartyDraft {
  subject: string;
  email: string | null;
  role: PartyRole;
}

const ROLES: PartyRole[] = ["PRIMARY", "CO_TENANT", "OCCUPANT", "GUARANTOR"];

/** The first of next month, and a year later less a day: the usual term. */
export function defaultTerm(now = new Date()): [string, string] {
  const start = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const end = new Date(start.getFullYear() + 1, start.getMonth(), 0);
  return [isoDate(start), isoDate(end)];
}

/**
 * A lease as a draft: where, when, how much and who. Nothing is charged until it is signed, on the
 * lease's page. Tenants are people in the organization: invite them first (Team).
 */
export function NewLeasePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const properties = useProperties();
  const create = useCreateLease();

  const [propertyId, setPropertyId] = useState(params.get("propertyId") ?? "");
  const [unitId, setUnitId] = useState(params.get("unitId") ?? "");
  const [[start, end], setTerm] = useState(defaultTerm);
  const [rent, setRent] = useState("");
  const [deposit, setDeposit] = useState("");
  const [dueDay, setDueDay] = useState(1);
  const [parties, setParties] = useState<PartyDraft[]>([{ subject: "", email: null, role: "PRIMARY" }]);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  // The signed lease the form was filled from: kept with the lease once it is saved
  const [signed, setSigned] = useState<File | null>(null);
  const api = useApi();
  const occupancy = useOccupancy(propertyId);
  const members = useMembers();

  /** The assistant's reading into the form; tenants are matched to people in the organization by email. */
  function apply(draft: LeaseDraft, file: File) {
    setSigned(file);
    if (draft.startDate || draft.endDate) setTerm([draft.startDate ?? start, draft.endDate ?? end]);
    if (draft.monthlyRent) setRent(draft.monthlyRent.amount.toFixed(2));
    if (draft.securityDeposit) setDeposit(draft.securityDeposit.amount.toFixed(2));
    if (draft.dueDay) setDueDay(draft.dueDay);
    if (draft.unit) {
      const unit = units.find((u) => u.label.toLowerCase().replace(/^unit\s*/, "") === draft.unit!.toLowerCase().replace(/^unit\s*/, ""));
      if (unit) setUnitId(unit.unitId);
    }
    const found: PartyDraft[] = [];
    const missing: string[] = [];
    for (const t of draft.tenants) {
      const m = t.email ? (members.data ?? []).find((x) => x.email?.toLowerCase() === t.email!.toLowerCase()) : undefined;
      if (m && !found.some((f) => f.subject === m.subject)) found.push({ subject: m.subject, email: m.email, role: t.role });
      else if (!m) missing.push(t.email ? `${t.name} (${t.email})` : t.name);
    }
    if (found.length > 0) {
      if (!found.some((f) => f.role === "PRIMARY")) found[0] = { ...found[0]!, role: "PRIMARY" };
      setParties(found);
    }
    setUnmatched(missing);
  }

  const units = occupancy.data ?? [];
  const chosen = parties.filter((p) => p.subject);
  const valid =
    propertyId !== "" &&
    (unitId !== "" || units.length === 1) &&
    start !== "" &&
    end > start &&
    MONEY.test(rent) &&
    MONEY.test(deposit || "0") &&
    chosen.some((p) => p.role === "PRIMARY");

  return (
    <>
      <PageHeader title="New lease" subtitle="Saved as a draft; nothing is charged until it is signed." />
      <form
        className="panel stack form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          create.mutate(
            {
              propertyId,
              unitId: unitId || units[0]?.unitId,
              startDate: start,
              endDate: end,
              monthlyRent: rent,
              securityDeposit: deposit || "0",
              currency: "USD",
              dueDay,
              parties: chosen.map((p) => ({ subject: p.subject, email: p.email, role: p.role })),
            },
            {
              onSuccess: async (lease) => {
                // Best effort: the lease is saved either way, and the file can be added on its page
                if (signed) await attachFile(api, "LEASE", lease.id, "LEASE_AGREEMENT", signed).catch(() => undefined);
                navigate(`/leases/${lease.id}`);
              },
            },
          );
        }}
      >
        <h2>Where</h2>
        <div className="row">
          <Field label="Property">
            <select
              required
              value={propertyId}
              onChange={(e) => {
                setPropertyId(e.target.value);
                setUnitId("");
              }}
            >
              <option value="">{properties.isPending ? "Loading…" : "Choose a property"}</option>
              {(properties.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.line1}, {p.city}
                </option>
              ))}
            </select>
          </Field>
          {propertyId && (
            <Field label="Unit" hint={units.some((u) => u.status !== "VACANT") ? "Occupied units can still be leased from a later date" : undefined}>
              <select required={units.length > 1} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                <option value="">{occupancy.isPending ? "Loading…" : units.length === 1 ? units[0]?.label : "Choose a unit"}</option>
                {units.map((u) => (
                  <option key={u.unitId} value={u.unitId} disabled={u.status === "OFFLINE"}>
                    {u.label} · {label(u.status)}
                    {u.leaseEnds ? ` until ${u.leaseEnds}` : ""}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {properties.isError && <ErrorBox error={properties.error} />}
        <FillFromLease propertyId={propertyId} onDraft={apply} />

        <h2>Term and rent</h2>
        <div className="row">
          <Field label="Starts">
            <input type="date" required value={start} onChange={(e) => setTerm([e.target.value, end])} />
          </Field>
          <Field label="Ends">
            <input type="date" required min={start} value={end} onChange={(e) => setTerm([start, e.target.value])} />
          </Field>
          <Field label="Monthly rent (USD)">
            <input required inputMode="decimal" size={10} placeholder="1850.00" value={rent} onChange={(e) => setRent(e.target.value)} />
          </Field>
          <Field label="Deposit (USD)">
            <input inputMode="decimal" size={10} placeholder="0" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
          </Field>
          <Field label="Rent due on day">
            <input type="number" min={1} max={28} value={dueDay} onChange={(e) => setDueDay(e.target.valueAsNumber || 1)} />
          </Field>
        </div>
        {end !== "" && start !== "" && end <= start && <p className="owed small">The lease must end after it starts.</p>}
        {rent !== "" && !MONEY.test(rent) && <p className="owed small">Rent is an amount like 1850 or 1850.00.</p>}

        <h2>Who</h2>
        <p className="muted small">
          One primary tenant, and anyone else on the lease. Not listed? Invite them on the Team page first.
        </p>
        {unmatched.length > 0 && (
          <p className="owed small">
            Named in the lease but not in your organization yet: {unmatched.join(", ")}. Invite them as tenants on the
            Team page, then choose them here.
          </p>
        )}
        {parties.map((p, i) => (
          <div className="row" key={i}>
            <MemberSelect
              label={`Person ${i + 1}`}
              value={p.subject}
              exclude={parties.map((q) => q.subject)}
              onChange={(m) =>
                setParties(parties.map((q, j) => (j === i ? { ...q, subject: m?.subject ?? "", email: m?.email ?? null } : q)))
              }
            />
            <select
              aria-label={`Role of person ${i + 1}`}
              value={p.role}
              onChange={(e) => setParties(parties.map((q, j) => (j === i ? { ...q, role: e.target.value as PartyRole } : q)))}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {label(r)}
                </option>
              ))}
            </select>
            {parties.length > 1 && (
              <button type="button" className="button small" onClick={() => setParties(parties.filter((_, j) => j !== i))}>
                Remove
              </button>
            )}
          </div>
        ))}
        <div className="row">
          <button
            type="button"
            className="button small"
            onClick={() => setParties([...parties, { subject: "", email: null, role: "CO_TENANT" }])}
          >
            Add a person
          </button>
        </div>

        {create.isError && <ErrorBox error={create.error} />}
        <div className="row">
          <button className="button primary" disabled={!valid || create.isPending}>
            {create.isPending ? "Saving…" : "Save draft"}
          </button>
          <button type="button" className="button" onClick={() => navigate(-1)}>
            Cancel
          </button>
        </div>
      </form>
    </>
  );
}
