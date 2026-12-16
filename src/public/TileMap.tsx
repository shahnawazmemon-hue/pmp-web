import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/**
 * A small slippy map of OpenStreetMap's tiles, with pins: drag to move, wheel or +/- to zoom.
 * No map library: the page shows a few tiles and a few dozen pins, which this does in a few lines.
 */
export interface MapPin {
  id: string;
  latitude: number;
  longitude: number;
  label: string;
}

export interface MapView {
  latitude: number;
  longitude: number;
  zoom: number;
}

/** "top,left,bottom,right" as the listings API takes it (north, west, south, east). */
export type Bbox = string;

const TILE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 18;

export function project(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const scale = TILE * 2 ** zoom;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * scale, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale };
}

export function unproject(x: number, y: number, zoom: number): { latitude: number; longitude: number } {
  const scale = TILE * 2 ** zoom;
  const lon = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  return { latitude: (180 / Math.PI) * Math.atan(Math.sinh(n)), longitude: lon };
}

/** The visible box, for "search this area". */
export function bboxOf(view: MapView, width: number, height: number): Bbox {
  const c = project(view.latitude, view.longitude, view.zoom);
  const nw = unproject(c.x - width / 2, c.y - height / 2, view.zoom);
  const se = unproject(c.x + width / 2, c.y + height / 2, view.zoom);
  const r = (n: number) => n.toFixed(5);
  return `${r(nw.latitude)},${r(nw.longitude)},${r(se.latitude)},${r(se.longitude)}`;
}

/** Centre and zoom that show every pin, for a box of this size. */
export function fit(pins: MapPin[], width: number, height: number, fallback: MapView): MapView {
  if (pins.length === 0) return fallback;
  if (pins.length === 1) return { latitude: pins[0]!.latitude, longitude: pins[0]!.longitude, zoom: 14 };
  const lats = pins.map((p) => p.latitude);
  const lons = pins.map((p) => p.longitude);
  const centre = { latitude: (Math.min(...lats) + Math.max(...lats)) / 2, longitude: (Math.min(...lons) + Math.max(...lons)) / 2 };
  for (let zoom = 15; zoom > MIN_ZOOM; zoom--) {
    const a = project(Math.max(...lats), Math.min(...lons), zoom);
    const b = project(Math.min(...lats), Math.max(...lons), zoom);
    if (b.x - a.x < width - 80 && b.y - a.y < height - 80) return { ...centre, zoom };
  }
  return { ...centre, zoom: MIN_ZOOM };
}

export function TileMap({
  view,
  onViewChange,
  pins,
  selected,
  onSelect,
  height: preferred = 420,
}: {
  view: MapView;
  onViewChange: (view: MapView, size: { width: number; height: number }) => void;
  pins: MapPin[];
  selected?: string;
  onSelect?: (id: string) => void;
  height?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  // The height it was given, until it is laid out: a stylesheet may stretch it (the search page's map fills the column)
  const [measured, setMeasured] = useState<number | null>(null);
  const height = measured ?? preferred;
  const drag = useRef<{ x: number; y: number; centre: { x: number; y: number }; moved: boolean } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => {
      setWidth(element.clientWidth || 640);
      setMeasured(element.clientHeight || null);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const centre = project(view.latitude, view.longitude, view.zoom);
  const left = centre.x - width / 2 - offset.x;
  const top = centre.y - height / 2 - offset.y;
  const count = 2 ** view.zoom;
  const tiles: { key: string; x: number; y: number; src: string }[] = [];
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
      if (ty < 0 || ty >= count) continue;
      const wrapped = ((tx % count) + count) % count;
      tiles.push({
        key: `${view.zoom}/${tx}/${ty}`,
        x: tx * TILE - left,
        y: ty * TILE - top,
        src: `https://tile.openstreetmap.org/${view.zoom}/${wrapped}/${ty}.png`,
      });
    }
  }

  const zoomTo = (zoom: number) => {
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    if (z !== view.zoom) onViewChange({ ...view, zoom: z }, { width, height });
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { x: e.clientX, y: e.clientY, centre, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.current.moved = true;
    setOffset({ x: dx, y: dy });
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved) return setOffset({ x: 0, y: 0 });
    const next = unproject(d.centre.x - offset.x, d.centre.y - offset.y, view.zoom);
    setOffset({ x: 0, y: 0 });
    onViewChange({ ...view, ...next }, { width, height });
  };

  return (
    <div
      ref={box}
      className="tile-map"
      style={{ height: preferred }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onWheel={(e) => zoomTo(view.zoom + (e.deltaY < 0 ? 1 : -1))}
      role="application"
      aria-label="Map"
    >
      {tiles.map((t) => (
        <img key={t.key} src={t.src} alt="" draggable={false} className="tile" style={{ left: t.x, top: t.y }} />
      ))}
      {pins.map((pin) => {
        const p = project(pin.latitude, pin.longitude, view.zoom);
        const x = p.x - left, y = p.y - top;
        if (x < -40 || y < -20 || x > width + 40 || y > height + 20) return null;
        return (
          <button
            key={pin.id}
            type="button"
            className={pin.id === selected ? "pin selected" : "pin"}
            style={{ left: x, top: y }}
            onClick={() => onSelect?.(pin.id)}
          >
            {pin.label}
          </button>
        );
      })}
      <div className="map-zoom">
        <button type="button" aria-label="Zoom in" onClick={() => zoomTo(view.zoom + 1)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomTo(view.zoom - 1)}>
          −
        </button>
      </div>
      <a className="map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        © OpenStreetMap contributors
      </a>
    </div>
  );
}
