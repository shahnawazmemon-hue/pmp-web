import { LeaseReviewPanel } from "./LeaseReviewPanel";
import { WelcomeGuidePanel } from "./WelcomeGuide";
import { useState } from "react";
import { EquipmentPanel } from "./EquipmentPanel";
import { Link, useParams } from "react-router";
import { HouseRulesPanel } from "./HouseRulesPanel";
import { useOccupancy, useOwners, useProperty, useSetOwners, useUnits } from "../api/queries";
import type { OwnerShare } from "../api/types";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, PageHeader, Stat, StatusBadge } from "../components/ui";
import { date, label, money } from "../lib/format";
import { UnitForm } from "./UnitForm";
import { ListingEditor } from "./ListingEditor";
import { NoticesPanel } from "./Notices";
import { useMembers } from "../api/edits";
import { MemberSelect } from "../components/form";

export function PropertyPage() {
  const { propertyId = "" } = useParams();
  const property = useProperty(propertyId);
  const units = useUnits(propertyId);
  const occupancy = useOccupancy(propertyId);
  const { canManage } = useOrg();
  // "new" while adding a unit, a unit's id while changing it
  const [editing, setEditing] = useState<string | null>(null);

  if (property.isPending) return <Loading what="the property" />;
  if (property.isError) return <ErrorBox error={property.error} />;
  const p = property.data;
  const byUnit = new Map((occupancy.data ?? []).map((o) => [o.unitId, o]));
  const lettable = (units.data ?? []).filter((u) => !u.offline).length;
  const occupied = (occupancy.data ?? []).filter((o) => o.status === "OCCUPIED").length;

  return (
    <>
      <PageHeader
        title={p.line1}
        subtitle={[p.city, p.region, p.postalCode, p.countryCode].filter(Boolean).join(", ")}
        actions={
          canManage && (
            <Link className="button primary" to={`/leases/new?propertyId=${propertyId}`}>
              New lease
            </Link>
          )
        }
      />
      <section className="stats">
        <Stat label="Units" value={units.data?.length ?? "…"} />
        <Stat label="Occupied" value={occupancy.data ? `${occupied} of ${lettable}` : "…"} />
        <Stat label="Type" value={label(p.listing?.type)} />
      </section>

      <section className="panel">
        <h2>
          Units
          {canManage && editing === null && (
            <button className="button small" onClick={() => setEditing("new")}>
              Add unit
            </button>
          )}
        </h2>
        {editing === "new" && <UnitForm propertyId={propertyId} onDone={() => setEditing(null)} />}
        {units.isError && <ErrorBox error={units.error} />}
        {units.data && units.data.length === 0 && <Empty>No units yet.</Empty>}
        {units.data && units.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Unit</th>
                <th>Status</th>
                <th>Beds / baths</th>
                <th className="num">Market rent</th>
                <th>Lease</th>
                {canManage && <th />}
              </tr>
            </thead>
            <tbody>
              {units.data.map((u) => {
                const o = byUnit.get(u.id);
                if (editing === u.id) {
                  return (
                    <tr key={u.id}>
                      <td colSpan={canManage ? 6 : 5}>
                        <UnitForm propertyId={propertyId} unit={u} onDone={() => setEditing(null)} />
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr key={u.id}>
                    <td>{u.label}</td>
                    <td>{o ? <StatusBadge status={o.moveOutDate ? "NOTICE" : o.status} /> : "…"}</td>
                    <td>
                      {u.bedrooms ?? "—"} / {u.bathrooms ?? "—"}
                    </td>
                    <td className="num">{money(u.marketRent, u.currency)}</td>
                    <td>
                      {o?.leaseId ? (
                        <Link to={`/leases/${o.leaseId}`}>
                          {o.moveOutDate ? `Moving out ${date(o.moveOutDate)}` : `Until ${date(o.leaseEnds)}`}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    {canManage && (
                      <td className="actions-cell">
                        {o?.status === "VACANT" && (
                          <Link className="button small" to={`/leases/new?propertyId=${propertyId}&unitId=${u.id}`}>
                            Lease it
                          </Link>
                        )}
                        <button className="button small" disabled={editing !== null} onClick={() => setEditing(u.id)}>
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {units.data && <ListingEditor property={p} units={units.data} canEdit={canManage} />}
      <HouseRulesPanel propertyId={propertyId} canManage={canManage} />
      <EquipmentPanel propertyId={propertyId} canEdit={canManage} />
      {canManage && units.data && <WelcomeGuidePanel propertyId={propertyId} units={units.data} />}
      {canManage && <LeaseReviewPanel propertyId={propertyId} />}

      <NoticesPanel target={{ propertyId }} canSend={canManage} />

      <Owners propertyId={propertyId} />
    </>
  );
}

function Owners({ propertyId }: { propertyId: string }) {
  const { canManage } = useOrg();
  const owners = useOwners(propertyId);
  const save = useSetOwners(propertyId);
  const members = useMembers();
  const emailOf = new Map((members.data ?? []).map((m) => [m.subject, m.email]));
  const [draft, setDraft] = useState<OwnerShare[] | null>(null);
  const current = owners.data;

  const total = (draft ?? []).reduce((sum, o) => sum + (Number.isFinite(o.share) ? o.share : 0), 0);

  return (
    <section className="panel">
      <h2>
        Owners
        {canManage && !draft && current && (
          <button className="button small" onClick={() => setDraft(current.map((o) => ({ ...o })))}>
            Edit
          </button>
        )}
      </h2>
      {owners.isPending && <Loading />}
      {owners.isError && <ErrorBox error={owners.error} />}

      {!draft && owners.data && owners.data.length === 0 && <Empty>No owners recorded.</Empty>}
      {!draft && owners.data && owners.data.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Owner</th>
              <th className="num">Share</th>
            </tr>
          </thead>
          <tbody>
            {owners.data.map((o) => (
              <tr key={o.subject}>
                <td>{emailOf.get(o.subject) ?? <span className="mono">{o.subject}</span>}</td>
                <td className="num">{o.share}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {draft && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(
              draft.filter((o) => o.subject.trim()),
              { onSuccess: () => setDraft(null) },
            );
          }}
        >
          {draft.map((o, i) => (
            <div className="row" key={i}>
              <MemberSelect
                label="Owner"
                value={o.subject}
                exclude={draft.map((d) => d.subject)}
                onChange={(m) => setDraft(draft.map((d, j) => (j === i ? { ...d, subject: m?.subject ?? "" } : d)))}
              />
              <input
                aria-label="Share in percent"
                type="number"
                min="0.01"
                max="100"
                step="0.01"
                value={Number.isFinite(o.share) ? o.share : ""}
                onChange={(e) => setDraft(draft.map((d, j) => (j === i ? { ...d, share: e.target.valueAsNumber } : d)))}
              />
              <span>%</span>
              <button type="button" className="button small" onClick={() => setDraft(draft.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
          <div className="row">
            <button type="button" className="button small" onClick={() => setDraft([...draft, { subject: "", share: 0 }])}>
              Add owner
            </button>
            <span className={total > 100 ? "owed" : "muted"}>Total {Math.round(total * 100) / 100}%</span>
          </div>
          {save.isError && <ErrorBox error={save.error} />}
          <div className="row">
            <button className="button primary" disabled={save.isPending || total > 100}>
              Save owners
            </button>
            <button type="button" className="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
