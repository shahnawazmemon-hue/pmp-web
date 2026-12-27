import { useCallback, useMemo, useRef } from "react";
import { BankStatementPage } from "./pages/BankStatementPage";
import { RepeatRepairsPage } from "./pages/RepeatRepairsPage";
import { VerificationPage } from "./pages/VerificationPage";
import { VerificationReviewPage } from "./pages/VerificationReviewPage";
import { DeadlinesPage } from "./pages/DeadlinesPage";
import { SearchDocumentsPage } from "./pages/SearchDocumentsPage";
import { LateRentPage } from "./pages/LateRentPage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, Navigate, RouterProvider, useParams } from "react-router";
import { AuthProvider, useAuth } from "react-oidc-context";
import { WebStorageStateStore } from "oidc-client-ts";
import { ApiClient, ApiError } from "./api/client";
import { ApiProvider } from "./api/ApiProvider";
import { AuthGate, currentPath, onSigninCallback } from "./auth/AuthGate";
import type { AppConfig } from "./config";
import { Layout } from "./components/Layout";
import { OrgProvider, useOrg } from "./org/OrgProvider";
import { HomePage } from "./pages/HomePage";
import { RiskPage } from "./pages/RiskPage";
import { PortfolioPage } from "./pages/PortfolioPage";
import { PropertyPage } from "./pages/PropertyPage";
import { LeasePage } from "./pages/LeasePage";
import { BillsPage } from "./pages/BillsPage";
import { MyPropertiesPage } from "./pages/MyPropertiesPage";
import { OwnerPayoutsPage } from "./pages/OwnerPayoutsPage";
import { ProvidersPage } from "./pages/ProvidersPage";
import { LeasesPage } from "./pages/LeasesPage";
import { ProspectLink, ProspectsPage } from "./pages/ProspectsPage";
import { MaintenancePage } from "./pages/MaintenancePage";
import { RequestPage } from "./pages/RequestPage";
import { VendorsPage } from "./pages/VendorsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { NewPropertyPage } from "./pages/NewPropertyPage";
import { HouseCostsPage } from "./pages/HouseCostsPage";
import { ProsPage } from "./pages/ProsPage";
import { TaxYearPage } from "./pages/TaxYearPage";
import { NewLeasePage } from "./pages/NewLeasePage";
import { TeamPage } from "./pages/TeamPage";
import { NewOrganizationPage } from "./pages/NewOrganizationPage";
import { AcceptInvitationPage } from "./pages/AcceptInvitationPage";
import { InboxPage } from "./pages/InboxPage";
import { PublicApp } from "./public/PublicApp";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      // Retrying cannot fix "not allowed" or "not found"
      retry: (failures, error) =>
        !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failures < 2,
    },
  },
});

export function App({ config }: { config: AppConfig }) {
  // The public site: homes for rent, no sign-in
  if (window.location.pathname === "/homes" || window.location.pathname.startsWith("/homes/")) {
    return <PublicApp config={config} />;
  }
  const origin = window.location.origin;
  return (
    <AuthProvider
      authority={config.oidcAuthority}
      client_id={config.oidcClientId}
      redirect_uri={origin + "/"}
      post_logout_redirect_uri={origin + "/"}
      scope="openid profile email"
      userStore={new WebStorageStateStore({ store: window.sessionStorage })}
      onSigninCallback={onSigninCallback}
    >
      <AuthGate>
        <QueryClientProvider client={queryClient}>
          <SignedIn apiBase={config.apiBase} />
        </QueryClientProvider>
      </AuthGate>
    </AuthProvider>
  );
}

function SignedIn({ apiBase }: { apiBase: string }) {
  const auth = useAuth();
  const token = useRef<string | undefined>(undefined);
  const orgId = useRef<string | undefined>(undefined);
  token.current = auth.user?.access_token;

  const client = useMemo(
    () =>
      new ApiClient(apiBase, {
        token: () => token.current,
        orgId: () => orgId.current,
        onUnauthorized: () => void auth.signinRedirect({ state: { returnTo: currentPath() } }),
      }),
    // auth changes identity often; the client only calls signinRedirect, which works from any of them
    [apiBase],
  );
  const setOrg = useCallback((id: string) => {
    orgId.current = id;
  }, []);

  // An invitation's link: the person may belong to no organization yet, so this comes first
  if (window.location.pathname === "/invitations/accept") {
    return (
      <ApiProvider client={client}>
        <AcceptInvitationPage />
      </ApiProvider>
    );
  }

  return (
    <ApiProvider client={client}>
      <OrgProvider onChange={setOrg}>
        <Routes />
      </OrgProvider>
    </ApiProvider>
  );
}

function Routes() {
  const { isStaff } = useOrg();
  const router = useMemo(
    () =>
      createBrowserRouter([
        {
          path: "/",
          element: <Layout />,
          children: [
            { index: true, element: <HomePage /> },
            { path: "portfolio", element: <PortfolioPage /> },
            { path: "properties/new", element: <NewPropertyPage /> },
            { path: "properties/:propertyId", element: <PropertyPage /> },
            { path: "leases", element: <LeasesPage /> },
            { path: "leases/new", element: <NewLeasePage /> },
            { path: "leases/:leaseId", element: <LeasePage /> },
            // Links in notification emails
            { path: "leases/:leaseId/:part", element: <LeaseLink /> },
            { path: "service-requests/:requestId", element: <RequestLink /> },
            { path: "maintenance", element: <MaintenancePage /> },
            { path: "maintenance/:requestId", element: <RequestPage /> },
            { path: "team", element: <TeamPage /> },
            { path: "organizations/new", element: <NewOrganizationPage /> },
            { path: "vendors", element: <VendorsPage /> },
            { path: "bills", element: <BillsPage /> },
            { path: "owner-payouts", element: <OwnerPayoutsPage /> },
            { path: "my-properties", element: <MyPropertiesPage /> },
            { path: "providers", element: <ProvidersPage /> },
            { path: "reports", element: <ReportsPage /> },
            { path: "bank-statement", element: <BankStatementPage /> },
            { path: "risk", element: <RiskPage /> },
            { path: "collections", element: <LateRentPage /> },
            { path: "deadlines", element: <DeadlinesPage /> },
            { path: "insights", element: <RepeatRepairsPage /> },
            { path: "verification", element: <VerificationPage /> },
            { path: "verification-review", element: <VerificationReviewPage /> },
            { path: "search-files", element: <SearchDocumentsPage /> },
            { path: "house/costs", element: <HouseCostsPage /> },
            { path: "house/tax", element: <TaxYearPage /> },
            { path: "house/pros", element: <ProsPage /> },
            { path: "inbox", element: <InboxPage /> },
            { path: "tour-requests", element: <ProspectsPage tab="tours" /> },
            { path: "tour-requests/:id", element: <ProspectLink tab="tours" /> },
            { path: "applications", element: <ProspectsPage tab="applications" /> },
            { path: "applications/:id", element: <ProspectLink tab="applications" /> },
            { path: "*", element: <NotFoundPage /> },
          ],
        },
      ]),
    [isStaff],
  );
  return <RouterProvider router={router} />;
}

function LeaseLink() {
  const { leaseId } = useParams();
  return <Navigate to={`/leases/${leaseId}`} replace />;
}

function RequestLink() {
  const { requestId } = useParams();
  return <Navigate to={`/maintenance/${requestId}`} replace />;
}

