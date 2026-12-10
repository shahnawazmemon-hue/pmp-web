import { useEffect, useRef, type ReactNode } from "react";
import { useAuth } from "react-oidc-context";

/** Where to come back to after signing in. */
export interface SignInState {
  returnTo: string;
}

export function currentPath(): string {
  return window.location.pathname + window.location.search + window.location.hash;
}

/**
 * Nothing below renders until the person is signed in. Signed out, it sends them to Keycloak
 * (authorization code with PKCE) and brings them back to the page they asked for.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const redirecting = useRef(false);

  useEffect(() => {
    if (auth.isLoading || auth.isAuthenticated || auth.activeNavigator || auth.error || redirecting.current) return;
    redirecting.current = true;
    void auth.signinRedirect({ state: { returnTo: currentPath() } satisfies SignInState });
  }, [auth]);

  if (auth.error) {
    return (
      <div className="center-card">
        <h1>Could not sign you in</h1>
        <p className="muted">{auth.error.message}</p>
        <button
          className="button primary"
          onClick={() => {
            redirecting.current = false;
            void auth.signinRedirect({ state: { returnTo: "/" } satisfies SignInState });
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (!auth.isAuthenticated) {
    return <div className="center-card muted">Signing you in…</div>;
  }
  return <>{children}</>;
}

/** After Keycloak sends the person back: drop the code from the address and return to where they were. */
export function onSigninCallback(user: { state?: unknown } | void): void {
  const state = user && typeof user === "object" ? (user.state as Partial<SignInState> | undefined) : undefined;
  const returnTo = typeof state?.returnTo === "string" && state.returnTo.startsWith("/") ? state.returnTo : "/";
  window.history.replaceState(null, "", returnTo);
}
