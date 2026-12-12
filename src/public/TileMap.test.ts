import { describe, expect, it } from "vitest";
import { bboxOf, fit, project, unproject } from "./TileMap";

describe("map projection", () => {
  it("goes there and back", () => {
    const p = project(41.8781, -87.6298, 12);
    const back = unproject(p.x, p.y, 12);
    expect(back.latitude).toBeCloseTo(41.8781, 5);
    expect(back.longitude).toBeCloseTo(-87.6298, 5);
  });

  it("puts the equator and the prime meridian in the middle of the world", () => {
    expect(project(0, 0, 0)).toEqual({ x: 128, y: 128 });
  });

  it("gives the visible box as north, west, south, east", () => {
    const [north, west, south, east] = bboxOf({ latitude: 41.88, longitude: -87.63, zoom: 12 }, 600, 400).split(",").map(Number);
    expect(north!).toBeGreaterThan(41.88);
    expect(south!).toBeLessThan(41.88);
    expect(west!).toBeLessThan(-87.63);
    expect(east!).toBeGreaterThan(-87.63);
  });

  it("fits every pin, or the fallback when there are none", () => {
    const fallback = { latitude: 1, longitude: 2, zoom: 5 };
    expect(fit([], 600, 400, fallback)).toBe(fallback);
    const view = fit(
      [
        { id: "a", latitude: 41.88, longitude: -87.63, label: "" },
        { id: "b", latitude: 42.05, longitude: -87.68, label: "" },
      ],
      600,
      400,
      fallback,
    );
    expect(view.latitude).toBeCloseTo(41.965, 3);
    expect(view.zoom).toBeGreaterThanOrEqual(9);
    expect(view.zoom).toBeLessThanOrEqual(12);
  });
});
