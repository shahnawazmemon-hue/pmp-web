import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { Home } from "../api/home";
import { OrgContext } from "../org/OrgProvider";
import { NoOrganizationHome } from "../org/NoOrganizationHome";
import { HomePage } from "./HomePage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function renderHome(home: Partial<Home>) {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
    String(input).includes("/v1/home") ? json(200, { unavailable: [], ...home }) : json(404, { status: 404 }),
  );
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MEMBER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: false, canManage: false }}>
          <MemoryRouter>
            <HomePage />
          </MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe("HomePage", () => {
  it("shows a tenant their home: what they owe and what is due next", async () => {
    renderHome({
      roles: ["TENANT"],
      tenant: {
        homes: [{
          leaseId: "l1", address: "12 Home St, Chicago", unit: "1A", owed: { amount: 1500, currency: "USD" }, autopay: false,
          nextCharge: { kind: "CHARGE", title: "RENT", amount: { amount: 1500, currency: "USD" }, date: "2026-12-01", status: "LATE" },
          leaseEnds: "2027-02-15",
        }],
        openRequests: [{ kind: "REPAIR", id: "r1", title: "Leaking tap", status: "OPEN" }],
      },
    });
    expect(await screen.findByText("1A")).toBeInTheDocument();
    expect(screen.getByText("Overdue since")).toBeInTheDocument();
    expect(screen.getAllByText("$1,500.00").length).toBeGreaterThan(0);
    expect(screen.getByText("Leaking tap")).toBeInTheDocument();
    expect(screen.queryByText("Your organization")).not.toBeInTheDocument();
  });

  it("gives someone who is both an owner and a vendor a section for each", async () => {
    renderHome({
      roles: ["OWNER", "VENDOR"],
      owner: {
        currency: "USD", monthNet: { amount: 900, currency: "USD" }, month: { amount: 1500, currency: "USD" },
        monthExpenses: { amount: 600, currency: "USD" }, yearNet: { amount: 9000, currency: "USD" },
        yearCollected: { amount: 15000, currency: "USD" }, properties: 1, units: 2, occupied: 1, vacant: 1,
        occupancyPercent: 50, leasesEnding: [], openRepairs: [], repairCostsThisYear: { amount: 600, currency: "USD" },
        letters: [{ kind: "LETTER", id: "n1", title: "November at 12 Home St", detail: "Hello, all well.", date: "2026-12-01", status: "UNREAD" }],
      },
      vendor: { names: ["Rivera Plumbing"], offered: 2, activeJobs: [], jobsDoneThisYear: 7, billsUnpaid: 1,
        billedUnpaid: { USD: 300 }, payoutsOnTheWay: {} },
    });
    expect(await screen.findByRole("heading", { name: "Your properties" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your jobs" })).toBeInTheDocument();
    expect(screen.getByText("$900.00")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("November at 12 Home St")).toBeInTheDocument();
    expect(screen.getByText("Rivera Plumbing")).toBeInTheDocument();
    expect(screen.getByText("$300.00")).toBeInTheDocument();
  });

  it("links a manager's numbers to where they come from", async () => {
    renderHome({
      roles: ["STAFF"],
      staff: {
        canApprove: true, units: 2, occupied: 1, onNotice: 0, vacant: 1, occupancyPercent: 50, monthlyRent: {}, owed: {},
        leasesOwing: 0, openRepairs: 3, emergencies: 0, repairsAwaiting: 1,
        repairsToApprove: [{ kind: "REPAIR", id: "r1", title: "Leaking tap", status: "AWAITING_APPROVAL" }],
        billsAwaiting: 1, billsToApprove: [{ kind: "BILL", id: "b1", title: "Rivera Plumbing", status: "PENDING_APPROVAL" }],
        leasesEnding: 1, endingSoon: [{ kind: "LEASE", id: "l1", title: "12 Home St · 1A", status: "OCCUPIED" }],
        warnings: 0, topWarnings: [],
      },
    });
    expect(await screen.findByRole("link", { name: /Repairs to approve/ })).toHaveAttribute("href", "/maintenance?tab=approval");
    expect(screen.getByRole("link", { name: /Open repairs/ })).toHaveAttribute("href", "/maintenance?tab=all");
    expect(screen.getByRole("link", { name: "Leaking tap" })).toHaveAttribute("href", "/maintenance/r1");
    expect(screen.getByRole("link", { name: "12 Home St · 1A" })).toHaveAttribute("href", "/leases/l1");
    expect(screen.getByRole("link", { name: "Rivera Plumbing" })).toHaveAttribute("href", "/bills?status=PENDING_APPROVAL");
  });

  it("tells someone with nothing here yet how to start", async () => {
    renderHome({ roles: ["NEWCOMER"] });
    expect(await screen.findByText("Nothing here yet")).toBeInTheDocument();
  });

  it("shows a marketplace provider in no organization their work, above the ways to join one", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v1/home")) {
        return json(200, {
          roles: ["PROVIDER"], unavailable: [],
          provider: { id: "p1", businessName: "Northern Pipes", status: "SUBMITTED", available: false, offered: 0,
            activeJobs: [], jobsDoneThisYear: 0, receivedThisYear: {}, feesThisYear: {}, onTheWay: {} },
        });
      }
      return json(200, {});
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ApiProvider client={new ApiClient("", { token: () => "t", orgId: () => undefined }, fetchMock)}>
          <NoOrganizationHome onCreated={vi.fn()} />
        </ApiProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Waiting for the platform's review")).toBeInTheDocument();
    expect(await screen.findByText("What brings you here?")).toBeInTheDocument();
    const home = fetchMock.mock.calls.find(([u]) => String(u).includes("/v1/home"));
    expect(new Headers(home?.[1]?.headers).get("X-Org-Id")).toBeNull();
  });
});
