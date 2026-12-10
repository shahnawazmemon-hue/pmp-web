/**
 * Where the console finds its API and its sign-in. In a container these come from /config.json,
 * written at start-up from environment variables, so one image serves every environment. In
 * development they come from .env / .env.lan (VITE_* variables).
 */
export interface AppConfig {
  /** Prefix for API calls. Empty: the API is on the console's own origin (the normal case). */
  apiBase: string;
  oidcAuthority: string;
  oidcClientId: string;
}

const fromBuild: AppConfig = {
  apiBase: "",
  oidcAuthority: import.meta.env.VITE_OIDC_AUTHORITY ?? "http://localhost:8180/realms/pmp",
  oidcClientId: import.meta.env.VITE_OIDC_CLIENT_ID ?? "pmp-web",
};

export async function loadConfig(fetchImpl: typeof fetch = fetch): Promise<AppConfig> {
  try {
    const response = await fetchImpl("/config.json", { cache: "no-store" });
    // The dev server answers unknown paths with index.html: only real JSON counts
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.includes("json")) return fromBuild;
    const runtime = (await response.json()) as Partial<AppConfig>;
    return {
      apiBase: runtime.apiBase ?? fromBuild.apiBase,
      oidcAuthority: runtime.oidcAuthority || fromBuild.oidcAuthority,
      oidcClientId: runtime.oidcClientId || fromBuild.oidcClientId,
    };
  } catch {
    return fromBuild;
  }
}
