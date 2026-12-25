import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "react-oidc-context";
import { ApiError } from "../api/client";
import { currentPath } from "../auth/AuthGate";
import { date, label } from "../lib/format";
import {
  distance,
  useApply,
  useListing,
  useAskListing,
  useListingBadges,
  useNearby,
  useRequestTour,
  type Listing,
  type ListingMedia,
  type NearbyPlace,
} from "./api";
import { facts, rent } from "./SearchPage";
import { TileMap, type MapView } from "./TileMap";

const CATEGORIES: { key: NearbyPlace["category"]; title: string }[] = [
  { key: "SCHOOL", title: "Schools" },
  { key: "GROCERY", title: "Groceries" },
  { key: "TRANSIT", title: "Transit" },
  { key: "PARK", title: "Parks" },
  { key: "HEALTH", title: "Health care" },
  { key: "RESTAURANT", title: "Places to eat" },
];

/** One home for rent: photos, video and floor plans, what it offers, what is near, a tour and an application. */
export function ListingPage() {
  const { unitId } = useParams();
  const listing = useListing(unitId);
  if (listing.isPending) return <div className="center-card muted">Loading…</div>;
  if (listing.isError || !listing.data) {
    const gone = listing.error instanceof ApiError && listing.error.status === 404;
    return (
      <div className="center-card">
        <h1>{gone ? "This home is no longer listed" : "Could not load this home"}</h1>
        <Link to="/homes">See other homes</Link>
      </div>
    );
  }
  const l = listing.data;
  return (
    <article className="listing-page">
      <p>
        <Link to="/homes">← All homes</Link>
      </p>
      <header className="listing-head">
        <div>
          <h1>
            {l.line1}
            {l.unitLabel && l.unitLabel !== "Main" ? `, ${l.unitLabel}` : ""}
          </h1>
          <p className="muted">
            {[l.city, l.region, l.postalCode].filter(Boolean).join(", ")}
          </p>
        </div>
        <div className="listing-price">
          <strong>{rent(l)}</strong>
          <span className="muted">/month</span>
        </div>
      </header>
      <VerifiedBadges unitId={l.id} />
      <Gallery media={l.media} />
      <div className="listing-columns">
        <div>
          <section>
            <h2>About this home</h2>
            <p>{facts(l)}</p>
            {l.availableFrom && <p>Available from {date(l.availableFrom)}</p>}
            {l.description && <p className="description">{l.description}</p>}
          </section>
          <Details listing={l} />
          <Location listing={l} />
        </div>
        <aside>
          <AskListing unitId={l.id} />
          <TourForm unitId={l.id} />
          <ApplySection listing={l} />
        </aside>
      </div>
    </article>
  );
}

function Gallery({ media }: { media: ListingMedia[] }) {
  const [index, setIndex] = useState(0);
  if (media.length === 0) return <div className="gallery empty muted">No photos yet</div>;
  const current = media[Math.min(index, media.length - 1)]!;
  return (
    <section className="gallery" aria-label="Photos, videos and floor plans">
      <div className="gallery-main">
        {current.kind === "VIDEO" && current.url ? (
          <video src={current.url} controls preload="metadata" aria-label={current.caption ?? "Video"} />
        ) : current.displayUrl ? (
          <img src={current.displayUrl} alt={current.caption ?? label(current.kind)} />
        ) : current.url ? (
          <a className="button" href={current.url} target="_blank" rel="noreferrer">
            Open the {current.kind === "FLOOR_PLAN" ? "floor plan" : "file"}
          </a>
        ) : null}
        {current.caption && <p className="caption">{current.caption}</p>}
      </div>
      {media.length > 1 && (
        <ol className="gallery-strip">
          {media.map((m, i) => (
            <li key={m.documentId}>
              <button
                type="button"
                className={i === index ? "selected" : undefined}
                onClick={() => setIndex(i)}
                aria-label={`${label(m.kind)} ${i + 1}${m.caption ? `: ${m.caption}` : ""}`}
              >
                {m.thumbUrl ? <img src={m.thumbUrl} alt="" /> : <span>{m.kind === "VIDEO" ? "▶ Video" : "Floor plan"}</span>}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Details({ listing: l }: { listing: Listing }) {
  const pets = { NONE: "No pets", CATS: "Cats allowed", DOGS: "Dogs allowed", CATS_AND_DOGS: "Cats and dogs allowed" }[
    l.pets as "NONE" | "CATS" | "DOGS" | "CATS_AND_DOGS"
  ];
  return (
    <section>
      <h2>Amenities and policies</h2>
      {l.amenities.length > 0 ? (
        <ul className="chips">
          {l.amenities.map((a) => (
            <li key={a}>{label(a)}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">No amenities listed.</p>
      )}
      <dl className="policies">
        <dt>Pets</dt>
        <dd>{pets ?? label(l.pets)}</dd>
        <dt>Smoking</dt>
        <dd>{l.smokingAllowed ? "Allowed" : "Not allowed"}</dd>
        <dt>Utilities included</dt>
        <dd>{l.utilitiesIncluded.length ? l.utilitiesIncluded.map(label).join(", ") : "None"}</dd>
      </dl>
    </section>
  );
}

function Location({ listing: l }: { listing: Listing }) {
  const nearby = useNearby(l.id);
  const [view, setView] = useState<MapView>({ latitude: l.latitude, longitude: l.longitude, zoom: 15 });
  return (
    <section>
      <h2>Location and what is nearby</h2>
      <TileMap
        view={view}
        onViewChange={setView}
        height={300}
        pins={[{ id: l.id, latitude: l.latitude, longitude: l.longitude, label: "Home" }]}
      />
      {nearby.isPending ? (
        <p className="muted">Looking around…</p>
      ) : nearby.data && nearby.data.places.length > 0 ? (
        <>
          <div className="nearby">
            {CATEGORIES.map(({ key, title }) => {
              const places = nearby.data.places.filter((p) => p.category === key);
              if (places.length === 0) return null;
              return (
                <div key={key}>
                  <h3>{title}</h3>
                  <ul>
                    {places.map((p) => (
                      <li key={`${p.name}-${p.latitude}`}>
                        <span>{p.name}</span>
                        <span className="muted">
                          {label(p.kind)} · {distance(p.distanceM)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          <p className="muted small">Distances as the crow flies. Places: {nearby.data.attribution}</p>
        </>
      ) : (
        <p className="muted">Nothing found nearby, or the map service did not answer.</p>
      )}
    </section>
  );
}

function TourForm({ unitId }: { unitId: string }) {
  const tour = useRequestTour(unitId);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    tour.mutate({
      name: String(f.get("name") ?? ""),
      email: String(f.get("email") ?? ""),
      phone: String(f.get("phone") ?? "") || undefined,
      preferredTimes: String(f.get("preferredTimes") ?? "") || undefined,
      message: String(f.get("message") ?? "") || undefined,
      website: String(f.get("website") ?? "") || undefined,
    });
  };
  if (tour.isSuccess) {
    return (
      <section className="panel">
        <h2>Tour requested</h2>
        <p>The property manager has your request and will contact you.</p>
      </section>
    );
  }
  return (
    <section className="panel">
      <h2>Ask for a tour</h2>
      <form onSubmit={submit} className="stack">
        <label>
          Name
          <input name="name" required maxLength={100} autoComplete="name" />
        </label>
        <label>
          Email
          <input name="email" type="email" required maxLength={254} autoComplete="email" />
        </label>
        <label>
          Phone (optional)
          <input name="phone" type="tel" maxLength={40} autoComplete="tel" />
        </label>
        <label>
          When suits you
          <input name="preferredTimes" maxLength={300} placeholder="Weekday evenings, Saturday morning" />
        </label>
        <label>
          Message (optional)
          <textarea name="message" maxLength={2000} rows={3} />
        </label>
        {/* People never see this; robots fill it in */}
        <input name="website" tabIndex={-1} autoComplete="off" className="trap" aria-hidden="true" />
        {tour.isError && (
          <p className="error">
            {tour.error instanceof ApiError && tour.error.status === 429
              ? "Too many requests from here; try again later."
              : tour.error.message}
          </p>
        )}
        <button className="button primary" disabled={tour.isPending}>
          {tour.isPending ? "Sending…" : "Request a tour"}
        </button>
      </form>
    </section>
  );
}

function ApplySection({ listing: l }: { listing: Listing }) {
  const auth = useAuth();
  const apply = useApply();
  const [open, setOpen] = useState(window.location.hash === "#apply");

  if (apply.isSuccess) {
    return (
      <section className="panel" id="apply">
        <h2>Application sent</h2>
        <p>The property manager will review it and email you their decision.</p>
      </section>
    );
  }
  if (!auth.isAuthenticated) {
    return (
      <section className="panel" id="apply">
        <h2>Apply to rent</h2>
        <p className="muted">Sign in or create an account to send an application.</p>
        <button
          className="button"
          onClick={() => void auth.signinRedirect({ state: { returnTo: currentPath().split("#")[0] + "#apply" } })}
        >
          Sign in to apply
        </button>
      </section>
    );
  }
  if (!open) {
    return (
      <section className="panel" id="apply">
        <h2>Apply to rent</h2>
        <button className="button primary" onClick={() => setOpen(true)}>
          Start an application
        </button>
      </section>
    );
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim() || undefined;
    const income = text("monthlyIncome");
    apply.mutate({
      unitId: l.id,
      name: text("name") ?? "",
      email: text("email"),
      phone: text("phone"),
      moveIn: text("moveIn"),
      occupants: text("occupants") ? Number(text("occupants")) : undefined,
      pets: text("pets"),
      monthlyIncome: income ? Number(income) : undefined,
      currency: income ? (l.currency ?? "USD") : undefined,
      employer: text("employer"),
      currentAddress: text("currentAddress"),
      message: text("message"),
    });
  };
  return (
    <section className="panel" id="apply">
      <h2>Apply to rent</h2>
      <form onSubmit={submit} className="stack">
        <label>
          Full name
          <input name="name" required maxLength={100} defaultValue={auth.user?.profile.name ?? ""} />
        </label>
        <label>
          Email
          <input name="email" type="email" maxLength={254} defaultValue={auth.user?.profile.email ?? ""} />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" maxLength={40} />
        </label>
        <label>
          Move-in date
          <input name="moveIn" type="date" />
        </label>
        <label>
          People living there
          <input name="occupants" type="number" min={1} max={20} />
        </label>
        <label>
          Pets
          <input name="pets" maxLength={200} placeholder="None, or e.g. one cat" />
        </label>
        <label>
          Monthly income ({l.currency ?? "USD"})
          <input name="monthlyIncome" type="number" min={0} step="0.01" />
        </label>
        <label>
          Employer
          <input name="employer" maxLength={200} />
        </label>
        <label>
          Current address
          <input name="currentAddress" maxLength={300} />
        </label>
        <label>
          Anything else
          <textarea name="message" maxLength={2000} rows={3} />
        </label>
        <p className="muted small">Your application goes only to this home's property manager.</p>
        {apply.isError && <p className="error">{apply.error.message}</p>}
        <button className="button primary" disabled={apply.isPending}>
          {apply.isPending ? "Sending…" : "Send application"}
        </button>
      </form>
    </section>
  );
}

/** Verified facts about whoever lists the home; nothing shows when there are none. */
function VerifiedBadges({ unitId }: { unitId: string }) {
  const b = useListingBadges(unitId).data;
  if (!b || !(b.identityVerified || b.ownerVerified || b.licensedManager)) return null;
  return (
    <p className="row wrap" aria-label="Verified">
      {b.ownerVerified && <span className="badge good">✓ Owner verified</span>}
      {b.identityVerified && <span className="badge good">✓ Identity verified</span>}
      {b.licensedManager && <span className="badge good">✓ Licensed manager</span>}
      <span className="muted small">Checked by PMP. Never pay a deposit before you've seen the home.</span>
    </p>
  );
}

/** Questions about the home, answered from the listing at any hour; anything else goes to the landlord. */
function AskListing({ unitId }: { unitId: string }) {
  const ask = useAskListing(unitId);
  const [q, setQ] = useState("");
  const [turns, setTurns] = useState<{ fromVisitor: boolean; text: string }[]>([]);
  const [landlord, setLandlord] = useState(false);
  if (ask.error instanceof ApiError && ask.error.status === 501) return null;
  function send(e: FormEvent) {
    e.preventDefault();
    const question = q.trim();
    if (!question) return;
    const history = turns.slice(-6);
    setTurns((t) => [...t, { fromVisitor: true, text: question }]);
    setQ("");
    ask.mutate(
      { question, history },
      {
        onSuccess: (a) => {
          setTurns((t) => [...t, { fromVisitor: false, text: a.answer }]);
          setLandlord(a.askLandlord);
        },
      },
    );
  }
  return (
    <section className="ask-listing" aria-labelledby="ask-listing-title">
      <h2 id="ask-listing-title">Questions about this home?</h2>
      {turns.map((t, i) => (
        <p key={i} className={t.fromVisitor ? "you" : "answer"}>
          {t.fromVisitor ? <strong>You: </strong> : null}
          {t.text}
        </p>
      ))}
      {landlord && <p className="muted small">Ask the landlord in the tour request below.</p>}
      <form onSubmit={send} className="row">
        <input aria-label="Your question" maxLength={500} placeholder="Is parking included?" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="button" disabled={ask.isPending || !q.trim()}>
          {ask.isPending ? "…" : "Ask"}
        </button>
      </form>
      {ask.error && !(ask.error instanceof ApiError && ask.error.status === 501) && (
        <p className="muted small">{ask.error instanceof ApiError && ask.error.status === 429 ? "Too many questions for now; try later or ask in a tour request." : "Couldn't answer just now; ask in a tour request."}</p>
      )}
      <p className="muted small">Answered automatically from the listing; the landlord has the final word.</p>
    </section>
  );
}
