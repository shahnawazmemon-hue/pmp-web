import { useState } from "react";
import { useMarketplaceAdmin, useProviders, useReview } from "../api/marketplace";
import type { Provider, ProviderStatus } from "../api/types";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/ui";
import { date, dateTime, label, today } from "../lib/format";
import { CertificatesPanel } from "./CertificatesPanel";
import { FeesPanel } from "./FeesPanel";
import "./approval.css";

const TABS: Array<{ status: ProviderStatus; text: string }> = [
  { status: "SUBMITTED", text: "Waiting for review" },
  { status: "VERIFIED", text: "Verified" },
  { status: "SUSPENDED", text: "Suspended" },
  { status: "REJECTED", text: "Turned down" },
];

/**
 * The platform's review of marketplace providers: check their licence and insurance, then verify them
 * (they can go online and get jobs from any organization), turn them down, or suspend them later.
 */
export function ProvidersPage() {
  const admin = useMarketplaceAdmin();
  const [status, setStatus] = useState<ProviderStatus>("SUBMITTED");
  const providers = useProviders(status, admin.data === true);
  const [open, setOpen] = useState<string | null>(null);

  if (admin.isPending) return <Loading what="your access" />;
  if (admin.data !== true) {
    return (
      <>
        <PageHeader title="Providers" />
        <Empty>Only the platform's reviewers can see marketplace providers.</Empty>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Providers"
        subtitle="Repair providers in the marketplace. Verified providers can go online and get jobs from any organization, after its own vendors."
      />
      <div className="segmented" role="tablist" aria-label="Provider status">
        {TABS.map((t) => (
          <button key={t.status} role="tab" aria-selected={status === t.status} className={status === t.status ? "on" : ""}
            onClick={() => { setStatus(t.status); setOpen(null); }}>
            {t.text}
          </button>
        ))}
      </div>
      {providers.isPending && <Loading what="providers" />}
      {providers.isError && <ErrorBox error={providers.error} />}
      {providers.data && providers.data.length === 0 && (
        <Empty>{status === "SUBMITTED" ? "Nobody is waiting for review." : "None."}</Empty>
      )}
      {providers.data && providers.data.length > 0 && (
        <section className="panel">
          <table>
            <thead>
              <tr>
                <th>Provider</th>
                <th>Trades</th>
                <th>Area</th>
                <th>Signed up</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {providers.data.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.businessName}
                    <div className="muted small">{[p.contactName, p.phone, p.email].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td>{p.trades.map(label).join(", ")}</td>
                  <td>{p.serviceRadiusKm} km</td>
                  <td>{dateTime(p.createdAt)}</td>
                  <td>
                    <StatusBadge status={p.status} />
                    {p.status === "VERIFIED" && (
                      <div className="muted small">{p.available ? "Online" : "Offline"}</div>
                    )}
                  </td>
                  <td className="actions-cell">
                    <button className="button small" onClick={() => setOpen(open === p.id ? null : p.id)}>
                      {open === p.id ? "Close" : p.status === "SUBMITTED" ? "Review" : "Details"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {open && providers.data?.find((p) => p.id === open) && (
        <ProviderReview key={open} provider={providers.data.find((p) => p.id === open)!} onDone={() => setOpen(null)} />
      )}
      <FeesPanel />
    </>
  );
}

export function ProviderReview({ provider: p, onDone }: { provider: Provider; onDone: () => void }) {
  const review = useReview(p.id);
  const [note, setNote] = useState("");
  const [declining, setDeclining] = useState<"reject" | "suspend" | null>(null);
  const [reason, setReason] = useState("");
  const now = today();
  const lapsed = (d: string) => (d < now ? "owed" : "");

  return (
    <section className="panel approval pending" aria-labelledby="review-title">
      <h2 id="review-title">{p.businessName}</h2>
      <dl className="facts">
        <dt>Contact</dt>
        <dd>{[p.contactName, p.phone, p.email].filter(Boolean).join(" · ")}</dd>
        <dt>Trades</dt>
        <dd>{p.trades.map(label).join(", ")}</dd>
        <dt>Service area</dt>
        <dd>
          {p.serviceRadiusKm} km around {p.baseLatitude.toFixed(4)}, {p.baseLongitude.toFixed(4)}
        </dd>
        <dt>Licence</dt>
        <dd className={lapsed(p.licenseExpiresOn)}>
          <span className="mono">{p.licenseNumber}</span>
          {p.licenseRegion && <> ({p.licenseRegion})</>} · expires {date(p.licenseExpiresOn)}
        </dd>
        <dt>Insurance</dt>
        <dd className={lapsed(p.insuranceExpiresOn)}>
          {p.insuranceCarrier}, policy <span className="mono">{p.insurancePolicy}</span> · expires {date(p.insuranceExpiresOn)}
        </dd>
        {p.ratingCount > 0 && (
          <>
            <dt>Rating</dt>
            <dd>
              {p.rating} ★ ({p.ratingCount})
            </dd>
          </>
        )}
        {p.reviewedAt && (
          <>
            <dt>Last review</dt>
            <dd>
              {dateTime(p.reviewedAt)} by <span className="mono">{p.reviewedBy}</span>
              {p.reviewNote && <> · “{p.reviewNote}”</>}
            </dd>
          </>
        )}
      </dl>
      <CertificatesPanel providerId={p.id} />
      <p className="muted small">
        Check the licence with the issuing board and the insurance with the insurer before you verify.
      </p>

      {declining === null && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            review.mutate({ action: "verify", note }, { onSuccess: onDone });
          }}
        >
          {(p.status === "SUBMITTED" || p.status === "SUSPENDED") && (
            <label className="field">
              <span>Note (optional, the provider sees it)</span>
              <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            </label>
          )}
          {review.isError && <ErrorBox error={review.error} />}
          <div className="actions">
            {(p.status === "SUBMITTED" || p.status === "SUSPENDED") && (
              <button type="submit" className="button primary" disabled={review.isPending}>
                {review.isPending ? "Verifying…" : p.status === "SUSPENDED" ? "Verify again" : "Verify"}
              </button>
            )}
            {p.status === "SUBMITTED" && (
              <button type="button" className="button" onClick={() => setDeclining("reject")}>
                Turn down
              </button>
            )}
            {p.status === "VERIFIED" && (
              <button type="button" className="button danger" onClick={() => setDeclining("suspend")}>
                Suspend
              </button>
            )}
          </div>
        </form>
      )}

      {declining !== null && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) review.mutate({ action: declining, reason }, { onSuccess: onDone });
          }}
        >
          <label className="field">
            <span>Why? The provider sees this.</span>
            <textarea rows={3} maxLength={1000} autoFocus value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder={declining === "reject" ? "For example: the licence number doesn't match the state register." : "For example: insurance has lapsed."} />
          </label>
          {review.isError && <ErrorBox error={review.error} />}
          <div className="actions">
            <button type="submit" className="button danger" disabled={review.isPending || !reason.trim()}>
              {declining === "reject" ? "Turn down" : "Suspend"}
            </button>
            <button type="button" className="button" onClick={() => setDeclining(null)}>
              Back
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
