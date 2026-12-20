import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { ScreeningPanel } from "./ScreeningPanel";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const complete = {
  id: "s1", applicationId: "a1", applicantName: "Sam Rivera", listingTitle: "12 Elm St",
  checks: ["CREDIT", "CRIMINAL", "EVICTION", "IDENTITY"], fee: { amount: 40, currency: "USD" }, status: "COMPLETE",
  requestedBy: "m1", requestedAt: "2026-12-20T10:00:00Z", expiresAt: "2027-01-03T10:00:00Z", completedAt: "2026-12-20T11:00:00Z",
  identityVerified: true, creditScore: 702, evictions: 1, criminalRecords: 0, collections: 0, sample: true, purged: false,
};

const report = {
  screeningId: "s1", applicantName: "Sam Rivera", provider: "test", providerRef: "test_s1", providerContact: "Sample Screening Service",
  sample: true, completedAt: "2026-12-20T11:00:00Z", identity: { verified: true, notes: ["Name, date of birth and SSN match."] },
  credit: { score: 702, scoreModel: "VantageScore 4.0", factors: ["Short credit history"], openAccounts: 4, collections: 0,
    collectionsOwed: { amount: 0, currency: "USD" }, bankruptcies: 0, latePayments24Months: 0, monthlyDebt: { amount: 410, currency: "USD" } },
  evictions: [{ filedOn: "2023-03-14", court: "Cook County Circuit Court, IL", plaintiff: "Lakeside Apartments LLC",
    amount: { amount: 2850, currency: "USD" }, outcome: "Judgment for the landlord" }],
  criminal: [],
};

function renderPanel(fetchMock: typeof fetch, canManage: boolean, live = true) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage }}>
          <MemoryRouter>
            <ScreeningPanel applicationId="a1" live={live} canManage={canManage} />
          </MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe("ScreeningPanel", () => {
  it("lets a manager ask for a screening", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) => {
      if (init?.method === "POST") return json(200, { ...complete, status: "AWAITING_APPLICANT" });
      return json(200, []);
    });
    renderPanel(fetchMock, true);
    await userEvent.click(await screen.findByRole("button", { name: "Request screening" }));
    expect(fetchMock.mock.calls.some(([i, init]) => init?.method === "POST" && String(i).endsWith("/v1/applications/a1/screenings"))).toBe(true);
  });

  it("shows how it came out, and opens the report for managers only when asked", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/screenings/s1/report")) return json(200, report);
      return json(200, [complete]);
    });
    renderPanel(fetchMock, true);
    expect(await screen.findByText("Credit score 702")).toBeInTheDocument();
    expect(screen.getByText("1 eviction record")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([i]) => String(i).endsWith("/report"))).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Read the report" }));
    expect(await screen.findByText(/Lakeside Apartments LLC/)).toBeInTheDocument();
    expect(screen.getByText(/Sample report from the test screening service/)).toBeInTheDocument();
  });

  it("does not offer the report to staff", async () => {
    renderPanel(vi.fn<typeof fetch>().mockResolvedValue(json(200, [complete])), false);
    expect(await screen.findByText("Credit score 702")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Read the report" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request screening" })).not.toBeInTheDocument();
  });
});
