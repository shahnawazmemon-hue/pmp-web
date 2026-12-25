import { useState } from "react";
import { Link } from "react-router";
import { usePros } from "../api/house";
import { useCloseRepair, useOfferNearby, useSendToPro, useTakeBack } from "../api/houseRepairs";
import { useVendors } from "../api/queries";
import type { ServiceRequest, WorkOrder } from "../api/types";
import { Empty, ErrorBox, Loading } from "../components/ui";
import { label, today } from "../lib/format";

const lapsed = (day: string | null | undefined) => !!day && day < today();

/** A homeowner decides who comes: one of their own pros, one from the open market, or whoever nearby accepts first. */
export function ChoosePro({ request, orders }: { request: ServiceRequest; orders: WorkOrder[] }) {
  const vendors = useVendors();
  const market = usePros(request.category);
  const send = useSendToPro(request.id);
  const everyone = useOfferNearby(request.id);
  const close = useCloseRepair(request.id);
  const busy = send.isPending || everyone.isPending || close.isPending;
  const trade = label(request.category).toLowerCase();

  const said = new Map(orders.map((w) => [w.vendorId, w.status]));
  const before = (vendorId: string) => {
    const status = said.get(vendorId);
    return status === "DECLINED" ? "Said no to this one" : status === "LAPSED" ? "Didn't answer" : status === "WITHDRAWN" ? "Asked before" : undefined;
  };
  const mine = (vendors.data ?? []).filter((v) => v.active && v.trades.includes(request.category));
  const mineIds = new Set((vendors.data ?? []).map((v) => v.id));
  const nearby = (market.data ?? []).filter((p) => !p.vendorId || !mineIds.has(p.vendorId));

  return (
    <section className="panel stack" aria-labelledby="choose-pro-title">
      <h2 id="choose-pro-title">Choose who comes</h2>
      <p className="muted small">Nobody is contacted until you choose. They accept the job, agree a time with you, and you pay their bill afterwards.</p>

      <h3>My pros</h3>
      {vendors.isPending && <Loading what="your pros" />}
      {vendors.isError && <ErrorBox error={vendors.error} />}
      {vendors.data && mine.length === 0 && (
        <Empty>
          None of yours does {trade} yet. <Link to="/house/pros">Add one you know</Link>, or pick one below.
        </Empty>
      )}
      {mine.length > 0 && (
        <table aria-label="My pros">
          <tbody>
            {mine.map((v) => {
              const expired = lapsed(v.licenseExpiresOn) || lapsed(v.insuranceExpiresOn);
              return (
                <tr key={v.id}>
                  <td>
                    {v.name}
                    <div className="muted small">
                      {[
                        v.ratingCount > 0 && `${v.rating} ★ (${v.ratingCount})`,
                        expired ? "Licence or insurance has run out" : !v.licenseExpiresOn && "Licence and insurance not on file",
                        before(v.id),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </td>
                  <td className="actions-cell">
                    {v.userSubject ? (
                      <button className="button small primary" disabled={busy || expired} onClick={() => send.mutate({ vendorId: v.id })}>
                        Send to them
                      </button>
                    ) : v.phone ? (
                      <a className="button small" href={`tel:${v.phone}`}>
                        Call {v.phone}
                      </a>
                    ) : (
                      <span className="muted small">Not in the app: contact them yourself</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h3>Open market</h3>
      <p className="muted small">Pros the platform has checked, who work near your house and are taking jobs now.</p>
      {market.isPending && <Loading what="pros nearby" />}
      {market.isError && <ErrorBox error={market.error} />}
      {market.data && nearby.length === 0 && <Empty>No other {trade} pros near you are taking jobs right now.</Empty>}
      {nearby.length > 0 && (
        <table aria-label="Open market">
          <tbody>
            {nearby.map((p) => (
              <tr key={p.providerId}>
                <td>
                  {p.businessName}
                  <div className="muted small">
                    {[
                      `${p.distanceKm.toFixed(1)} km`,
                      p.rating != null && p.ratingCount > 0 ? `${p.rating.toFixed(1)} ★ (${p.ratingCount})` : "New",
                      p.licensed && "Licensed",
                      p.insured && "Insured",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </td>
                <td className="actions-cell">
                  <button className="button small primary" disabled={busy} onClick={() => send.mutate({ providerId: p.providerId })}>
                    Send to them
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="row">
        <button className={request.urgency === "EMERGENCY" ? "button primary" : "button"} disabled={busy} onClick={() => everyone.mutate()}>
          {everyone.isPending ? "Asking…" : "Offer it to everyone nearby"}
        </button>
        <span className="muted small">Your own pros first. The first to accept gets it.</span>
      </div>
      {everyone.data?.offered === 0 && (
        <p className="notice warn" role="status">
          Nobody nearby can be asked right now. Try again later, or choose someone above.
        </p>
      )}
      {(send.isError || everyone.isError || close.isError) && <ErrorBox error={send.error ?? everyone.error ?? close.error} />}
      <div className="row">
        <button
          className="button small"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Mark this repair as fixed?")) close.mutate();
          }}
        >
          It's fixed already
        </button>
        <span className="muted small">
          Did it yourself, or paid someone directly? Keep the receipt under <Link to="/house/costs">Costs and bills</Link>.
        </span>
      </div>
    </section>
  );
}

/** Takes the job back from a pro who doesn't answer or didn't come. Not once they have started. */
export function TakeBack({ requestId, orders, household }: { requestId: string; orders: WorkOrder[]; household: boolean }) {
  const back = useTakeBack(requestId);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const has = orders.filter((w) => w.status === "OFFERED" || w.status === "ACCEPTED");
  if (has.length === 0 || orders.some((w) => w.status === "IN_PROGRESS" || w.status === "COMPLETED")) return null;
  const accepted = has.some((w) => w.status === "ACCEPTED");
  return (
    <section className="panel stack" aria-label="Take the job back">
      {!asking && (
        <div className="row">
          <button className="button small" onClick={() => setAsking(true)}>
            {household ? "Take it back and choose someone else" : "Take the job back"}
          </button>
          <span className="muted small">{accepted ? "If they didn't come, or you changed your mind." : "Nobody has accepted yet."}</span>
        </div>
      )}
      {asking && (
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) back.mutate(reason.trim(), { onSuccess: () => setAsking(false) });
          }}
        >
          <label className="field">
            <span>Why? Kept with the repair.</span>
            <input autoFocus required maxLength={500} placeholder="They didn't answer" value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button className="button small primary" disabled={back.isPending}>
            {back.isPending ? "Taking it back…" : "Take it back"}
          </button>
          <button type="button" className="button small" onClick={() => setAsking(false)}>
            Keep it
          </button>
        </form>
      )}
      {back.isError && <ErrorBox error={back.error} />}
    </section>
  );
}
