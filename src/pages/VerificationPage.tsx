import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useProperties } from "../api/edits";
import { useUpload } from "../api/queries";
import {
  useClaimLicense,
  useClaimOwnership,
  useMyIdentity,
  useRefreshIdentity,
  useStartIdentity,
  useVerification,
  useWithdrawCheck,
  type VerificationCheck,
} from "../api/verification";
import { useOrg } from "../org/OrgProvider";
import { ErrorBox, Loading, PageHeader } from "../components/ui";
import { date, label } from "../lib/format";

/**
 * Show tenants who they're dealing with: your identity (an ID and a selfie), that you own the homes you
 * list, and a manager's licence. PMP's reviewers decide ownership and licences; badges then show on listings.
 */
export function VerificationPage() {
  const { canManage } = useOrg();
  const v = useVerification();
  return (
    <>
      <PageHeader title="Verification" subtitle="Badges on your listings help renters tell you apart from scams." />
      <IdentityCard />
      {v.isLoading && <Loading />}
      {v.error && <ErrorBox error={v.error} />}
      {v.data && (
        <>
          <section className="stats" aria-label="Badges">
            <span className={`badge ${v.data.badges.identity ? "good" : ""}`}>{v.data.badges.identity ? "✓" : "○"} Identity</span>
            <span className={`badge ${v.data.badges.ownedProperties.length ? "good" : ""}`}>
              {v.data.badges.ownedProperties.length ? "✓" : "○"} Owner of {v.data.badges.ownedProperties.length} home
              {v.data.badges.ownedProperties.length === 1 ? "" : "s"}
            </span>
            <span className={`badge ${v.data.badges.licenses.length ? "good" : ""}`}>
              {v.data.badges.licenses.length ? `✓ Licensed in ${v.data.badges.licenses.join(", ")}` : "○ Licence"}
            </span>
          </section>
          {canManage && <OwnershipForm />}
          {canManage && <LicenseForm />}
          <Checks checks={v.data.checks} canManage={canManage} />
        </>
      )}
    </>
  );
}

function IdentityCard() {
  const me = useMyIdentity();
  const start = useStartIdentity();
  const refresh = useRefreshIdentity();
  const [params] = useSearchParams();
  const [name, setName] = useState("");
  const back = params.get("back") === "1";
  useEffect(() => {
    if (back) refresh.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [back]);
  const i = me.data;
  if (!i) return me.error ? <ErrorBox error={me.error} /> : null;
  return (
    <section className="panel stack" aria-labelledby="identity-title">
      <h2 id="identity-title">Your identity</h2>
      {i.status === "VERIFIED" ? (
        <p>
          ✓ Verified as <strong>{i.verifiedName}</strong>
          {i.verifiedAt && ` on ${date(i.verifiedAt)}`}.{i.test && <span className="badge warn"> Test check: nothing was checked</span>}
        </p>
      ) : (
        <>
          <p className="muted small">
            You'll photograph a government ID and take a selfie on our ID partner's secure page. We keep only that you were
            verified and the name on the ID, never the ID itself.
          </p>
          {i.status === "PROCESSING" && <p>Your check is being reviewed; this usually takes a few minutes.</p>}
          {i.status === "REQUIRES_INPUT" && <p className="notice warn">That didn't work{i.error ? ` (${i.error})` : ""}. Please try again.</p>}
          <div className="row">
            <input aria-label="Your name as on your ID" placeholder="Your name as on your ID" value={name} onChange={(e) => setName(e.target.value)} />
            <button
              className="button primary"
              disabled={start.isPending || i.status === "PROCESSING"}
              onClick={() =>
                start.mutate(name.trim() || undefined, {
                  onSuccess: (s) => {
                    if (s.url) window.location.assign(s.url);
                  },
                })
              }
            >
              Verify my identity
            </button>
            {(i.status === "PENDING" || i.status === "PROCESSING") && (
              <button className="button" disabled={refresh.isPending} onClick={() => refresh.mutate()}>
                Check again
              </button>
            )}
          </div>
        </>
      )}
      {(start.error || refresh.error) && <ErrorBox error={start.error ?? refresh.error} />}
    </section>
  );
}

function OwnershipForm() {
  const properties = useProperties();
  const claim = useClaimOwnership();
  const [propertyId, setPropertyId] = useState("");
  const upload = useUpload("PROPERTY", propertyId || "none", "OTHER");
  const [file, setFile] = useState<File>();
  const busy = upload.isPending || claim.isPending;
  return (
    <section className="panel stack" aria-labelledby="ownership-title">
      <h2 id="ownership-title">Show that you own a home</h2>
      <p className="muted small">
        Upload a recent property tax bill, mortgage statement, homeowner's insurance declaration, HOA statement, or the deed.
        The assistant reads it and sets it against the address and your verified name; a PMP reviewer decides.
      </p>
      <div className="row wrap">
        <select aria-label="Property" value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
          <option value="">Choose the property</option>
          {(properties.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.line1}, {p.city}
            </option>
          ))}
        </select>
        <input type="file" aria-label="Ownership document" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0])} />
        <button
          className="button primary small"
          disabled={!propertyId || !file || busy}
          onClick={async () => {
            const doc = await upload.mutateAsync(file!);
            await claim.mutateAsync({ propertyId, documentId: doc.id });
            setFile(undefined);
          }}
        >
          {busy ? "Sending…" : "Send for review"}
        </button>
      </div>
      {(upload.error || claim.error) && <ErrorBox error={upload.error ?? claim.error} />}
    </section>
  );
}

function LicenseForm() {
  const claim = useClaimLicense();
  const [v, setV] = useState({ state: "", number: "", nameOnLicense: "" });
  return (
    <section className="panel stack" aria-labelledby="license-title">
      <h2 id="license-title">A manager's licence</h2>
      <p className="muted small">A real estate broker's or property manager's licence; the reviewer checks the state's register.</p>
      <div className="row wrap">
        <input aria-label="State" placeholder="IL" maxLength={2} value={v.state} onChange={(e) => setV({ ...v, state: e.target.value.toUpperCase() })} />
        <input aria-label="Licence number" placeholder="Licence number" value={v.number} onChange={(e) => setV({ ...v, number: e.target.value })} />
        <input aria-label="Name on the licence" placeholder="Name on the licence" value={v.nameOnLicense} onChange={(e) => setV({ ...v, nameOnLicense: e.target.value })} />
        <button
          className="button small"
          disabled={v.state.length !== 2 || !v.number.trim() || !v.nameOnLicense.trim() || claim.isPending}
          onClick={() => claim.mutate(v, { onSuccess: () => setV({ state: "", number: "", nameOnLicense: "" }) })}
        >
          Send for review
        </button>
      </div>
      {claim.error && <ErrorBox error={claim.error} />}
    </section>
  );
}

function Checks({ checks, canManage }: { checks: VerificationCheck[]; canManage: boolean }) {
  const withdraw = useWithdrawCheck();
  if (checks.length === 0) return null;
  return (
    <section className="panel" aria-labelledby="checks-title">
      <h2 id="checks-title">Sent for review</h2>
      <table>
        <thead>
          <tr>
            <th>What</th>
            <th>Sent</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {checks.map((c) => (
            <tr key={c.id}>
              <td>
                {c.kind === "OWNERSHIP" ? `Owner of ${c.address ?? "a property"}` : `${c.licenseState} licence ${c.licenseNumber}`}
                {c.reviewNote && <div className="muted small">{c.reviewNote}</div>}
              </td>
              <td>{date(c.createdAt)}</td>
              <td>
                <span className={`badge ${c.status === "APPROVED" ? "good" : c.status === "REJECTED" ? "bad" : ""}`}>{label(c.status)}</span>
                {c.validUntil && <div className="muted small">until {date(c.validUntil)}</div>}
              </td>
              <td>
                {canManage && c.status === "SUBMITTED" && (
                  <button className="button small" onClick={() => withdraw.mutate(c.id)}>
                    Withdraw
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
