import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("uses /config.json when the server has one", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ oidcAuthority: "http://kc/realms/pmp", oidcClientId: "pmp-web", apiBase: "" }), {
        headers: { "content-type": "application/json" },
      }),
    );
    await expect(loadConfig(fetchMock)).resolves.toMatchObject({ oidcAuthority: "http://kc/realms/pmp" });
  });

  it("falls back to the build's settings when the dev server answers with the page", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("<!doctype html>", { headers: { "content-type": "text/html" } }));
    const config = await loadConfig(fetchMock);
    expect(config.oidcClientId).toBe("pmp-web");
  });
});
