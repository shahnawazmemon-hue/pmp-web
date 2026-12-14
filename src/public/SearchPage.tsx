import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { label, money } from "../lib/format";
import { AMENITIES, PROPERTY_TYPES, useListings, type Listing, type ListingFilters } from "./api";
import { bboxOf, fit, TileMap, type MapView } from "./TileMap";
import { HouseIcon, SearchIcon } from "../components/Brand";

const PETS: Record<string, string> = { CATS: "Cats OK", DOGS: "Dogs OK", CATS_AND_DOGS: "Pets OK" };

const START: MapView = { latitude: 41.8781, longitude: -87.6298, zoom: 11 };
const KEYS = ["q", "minBedrooms", "maxRent", "types", "amenities", "pets", "bbox", "sort", "page"] as const;

/** Homes for rent: a list and a map, filters in the address so a search can be shared. */
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => {
    const f: ListingFilters = {};
    for (const key of KEYS) {
      const value = params.get(key);
      if (value) f[key] = value;
    }
    return f;
  }, [params]);
  const results = useListings(filters);
  const items = results.data?.items ?? [];
  const pins = items.map((l) => ({ id: l.id, latitude: l.latitude, longitude: l.longitude, label: pinLabel(l) }));

  const [view, setView] = useState<MapView | null>(null);
  const [moved, setMoved] = useState<{ view: MapView; width: number; height: number } | null>(null);
  const [selected, setSelected] = useState<string>();
  const shown = view ?? fit(pins, 640, 460, START);

  const set = (key: (typeof KEYS)[number], value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: true });
  };
  const amenities = new Set((filters.amenities ?? "").split(",").filter(Boolean));
  const toggleAmenity = (a: string) => {
    const next = new Set(amenities);
    if (next.has(a)) next.delete(a);
    else next.add(a);
    set("amenities", [...next].join(","));
  };

  return (
    <div className="public-search">
      <header className="hero">
        <h1>Find a place that feels like home</h1>
        <p>Real photos, what is nearby, and a tour in two taps.</p>
      </header>
      <form className="search-bar" onSubmit={(e) => e.preventDefault()} role="search">
        <label className="where">
          <SearchIcon />
          <input
            type="search"
            placeholder="City, neighborhood or ZIP"
            aria-label="Where"
            defaultValue={filters.q}
            onKeyDown={(e) => e.key === "Enter" && set("q", (e.target as HTMLInputElement).value.trim())}
            onBlur={(e) => set("q", e.target.value.trim())}
          />
        </label>
        <select aria-label="Bedrooms" value={filters.minBedrooms ?? ""} onChange={(e) => set("minBedrooms", e.target.value)}>
          <option value="">Any beds</option>
          {[0, 1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n === 0 ? "Studio+" : `${n}+ beds`}
            </option>
          ))}
        </select>
        <select aria-label="Most rent" value={filters.maxRent ?? ""} onChange={(e) => set("maxRent", e.target.value)}>
          <option value="">Any rent</option>
          {[1000, 1500, 2000, 2500, 3000, 4000, 5000].map((n) => (
            <option key={n} value={n}>
              Up to {money(n, "USD")}
            </option>
          ))}
        </select>
        <select aria-label="Type" value={filters.types ?? ""} onChange={(e) => set("types", e.target.value)}>
          <option value="">Any type</option>
          {PROPERTY_TYPES.map((t) => (
            <option key={t} value={t}>
              {label(t)}
            </option>
          ))}
        </select>
        <select aria-label="Pets" value={filters.pets ?? ""} onChange={(e) => set("pets", e.target.value)}>
          <option value="">Pets: any</option>
          <option value="cats">Cats allowed</option>
          <option value="dogs">Dogs allowed</option>
        </select>
        <details className="amenity-filter">
          <summary>Amenities{amenities.size ? ` (${amenities.size})` : ""}</summary>
          <div className="amenity-options">
            {AMENITIES.map((a) => (
              <label key={a}>
                <input type="checkbox" checked={amenities.has(a)} onChange={() => toggleAmenity(a)} /> {label(a)}
              </label>
            ))}
          </div>
        </details>
      </form>

      <div className="search-body">
        <section className="results" aria-live="polite">
          <p className="muted">
            {results.isPending
              ? "Searching…"
              : results.isError
                ? "Search is not available right now."
                : `${results.data?.total ?? 0} home${results.data?.total === 1 ? "" : "s"}${filters.bbox ? " in this area" : ""}`}
            {filters.bbox && (
              <button type="button" className="link-button" onClick={() => set("bbox", undefined)}>
                Show everywhere
              </button>
            )}
          </p>
          <ul className="result-list">
            {items.map((l) => (
              <li key={l.id} className={l.id === selected ? "selected" : undefined} onMouseEnter={() => setSelected(l.id)}>
                <ResultCard listing={l} />
              </li>
            ))}
          </ul>
        </section>
        <section className="map-panel">
          <TileMap
            view={shown}
            height={460}
            pins={pins}
            selected={selected}
            onSelect={(id) => {
              setSelected(id);
              document.getElementById(`listing-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }}
            onViewChange={(next, size) => {
              setView(next);
              setMoved({ view: next, ...size });
            }}
          />
          {moved && (
            <button
              type="button"
              className="button search-area"
              onClick={() => {
                set("bbox", bboxOf(moved.view, moved.width, moved.height));
                setMoved(null);
              }}
            >
              Search this area
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

function ResultCard({ listing: l }: { listing: Listing }) {
  const cover = l.media.find((m) => m.kind === "PHOTO" && m.thumbUrl);
  return (
    <Link to={`/homes/${l.id}`} className="result-card" id={`listing-${l.id}`}>
      {cover?.thumbUrl ? (
        <img src={cover.thumbUrl} alt={cover.caption ?? ""} loading="lazy" />
      ) : (
        <div className="no-photo" aria-hidden>
          <HouseIcon size={40} />
        </div>
      )}
      <div className="body">
        <div>
          <span className="price">{rent(l)}</span>
          <span className="muted small"> /month</span>
        </div>
        <div>{facts(l)}</div>
        <div className="muted small">
          {l.line1}
          {l.unitLabel && l.unitLabel !== "Main" ? `, ${l.unitLabel}` : ""}, {l.city}
        </div>
        <div className="tag-row">
          {l.amenities.slice(0, 2).map((a) => (
            <span key={a} className="tag">
              {label(a)}
            </span>
          ))}
          {l.pets !== "NONE" && <span className="tag coral">{PETS[l.pets] ?? "Pets OK"}</span>}
        </div>
      </div>
    </Link>
  );
}

/** "$2,100" on a pin: whole units, short. */
function pinLabel(l: Listing): string {
  if (l.askingRent == null) return "•";
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: l.currency ?? "USD", maximumFractionDigits: 0 })
      .format(l.askingRent);
  } catch {
    return String(Math.round(l.askingRent));
  }
}

export function rent(l: Listing): string {
  return l.askingRent != null ? money(l.askingRent, l.currency ?? "USD") : "Ask";
}

export function facts(l: Listing): string {
  const parts = [
    l.bedrooms == null ? null : l.bedrooms === 0 ? "Studio" : `${l.bedrooms} bd`,
    l.bathrooms == null ? null : `${l.bathrooms} ba`,
    l.areaSqFt == null ? null : `${l.areaSqFt.toLocaleString()} sq ft`,
    l.type ? label(l.type) : null,
  ];
  return parts.filter(Boolean).join(" · ");
}
