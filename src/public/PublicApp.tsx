import { useMemo, useRef } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, Link, NavLink, Outlet, RouterProvider } from "react-router";
import { Brand } from "../components/Brand";
import { AuthProvider, useAuth } from "react-oidc-context";
import { WebStorageStateStore } from "oidc-client-ts";
import { ApiClient, ApiError } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { onSigninCallback } from "../auth/AuthGate";
import type { AppConfig } from "../config";
import { label } from "../lib/format";
import { ListingPage } from "./ListingPage";
import { ScreeningPage } from "./ScreeningPage";
import { SearchPage } from "./SearchPage";
import { useMyApplications, useMyScreenings } from "./api";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failures, error) => !(error instanceof ApiError && error.status < 500) && failures < 2,
    },
  },
});

/**
 * The public site under /homes: anyone can search and look, no sign-in. Signing in is only asked
 * for to apply, and brings the person back to the home they were looking at.
 */
export function PublicApp({ config }: { config: AppConfig }) {
  const origin = window.location.origin;
  return (
    <AuthProvider
      authority={config.oidcAuthority}
      client_id={config.oidcClientId}
      redirect_uri={origin + "/homes"}
      post_logout_redirect_uri={origin + "/homes"}
      scope="openid profile email"
      userStore={new WebStorageStateStore({ store: window.sessionStorage })}
      onSigninCallback={onSigninCallback}
    >
      <QueryClientProvider client={queryClient}>
        <PublicClient apiBase={config.apiBase} />
      </QueryClientProvider>
    </AuthProvider>
  );
}

function PublicClient({ apiBase }: { apiBase: string }) {
  const auth = useAuth();
  const token = useRef<string | undefined>(undefined);
  token.current = auth.user?.access_token;
  const client = useMemo(
    () => new ApiClient(apiBase, { token: () => token.current, orgId: () => undefined }),
    [apiBase],
  );
  const router = useMemo(
    () =>
      createBrowserRouter([
        {
          path: "/homes",
          element: <PublicLayout />,
          children: [
            { index: true, element: <SearchPage /> },
            { path: "applications", element: <MyApplicationsPage /> },
            { path: "screenings/:id", element: <ScreeningPage /> },
            { path: ":unitId", element: <ListingPage /> },
          ],
        },
      ]),
    [],
  );
  return (
    <ApiProvider client={client}>
      <RouterProvider router={router} />
    </ApiProvider>
  );
}

function PublicLayout() {
  const auth = useAuth();
  return (
    <div className="public">
      <header className="public-top">
        <Brand to="/homes" />
        <nav aria-label="Site">
          <NavLink to="/homes" end>
            Rent
          </NavLink>
          {auth.isAuthenticated && <NavLink to="/homes/applications">My applications</NavLink>}
        </nav>
        <span className="spacer" />
        {auth.isAuthenticated ? (
          <button className="button small" onClick={() => void auth.signoutRedirect()}>
            Sign out
          </button>
        ) : (
          <button className="button small" onClick={() => void auth.signinRedirect({ state: { returnTo: window.location.pathname } })}>
            Sign in
          </button>
        )}
      </header>
      <main className="public-main">
        <Outlet />
      </main>
    </div>
  );
}

function MyApplicationsPage() {
  const auth = useAuth();
  const mine = useMyApplications(auth.isAuthenticated);
  const screenings = useMyScreenings(auth.isAuthenticated);
  const waiting = (screenings.data ?? []).filter((s) => s.status === "AWAITING_APPLICANT" || s.status === "PAYMENT_FAILED");
  if (!auth.isAuthenticated) {
    return (
      <div className="center-card">
        <h1>My applications</h1>
        <button className="button primary" onClick={() => void auth.signinRedirect({ state: { returnTo: "/homes/applications" } })}>
          Sign in
        </button>
      </div>
    );
  }
  return (
    <section>
      <h1>My applications</h1>
      {waiting.map((s) => (
        <p key={s.id} className="notice warn">
          <span>The property manager for {s.listingTitle} asks for a credit and background check.</span>
          <Link className="button small primary" to={`/homes/screenings/${s.id}`}>
            Complete it
          </Link>
        </p>
      ))}
      {mine.isPending ? (
        <p className="muted">Loading…</p>
      ) : !mine.data?.length ? (
        <p className="muted">
          None yet. <Link to="/homes">Find a home</Link>
        </p>
      ) : (
        <ul className="result-list">
          {mine.data.map((a) => (
            <li key={a.id}>
              <Link to={`/homes/${a.unitId}`}>{a.listingTitle}</Link> <span className="badge">{label(a.status)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
