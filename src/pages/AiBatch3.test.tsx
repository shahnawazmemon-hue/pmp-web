import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { PaymentPlanPanel } from "./PaymentPlanPanel";
import { LateRentPage } from "./LateRentPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function renderIt(ui: React.ReactNode, fetchMock: typeof fetch) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
          <MemoryRouter>{ui}</MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe("late rent", () => {
  it("lists leases at risk with the reasons", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).includes("/v1/collections/at-risk")
        ? json(200, [
            {
              leaseId: "l1", propertyId: "p1", address: "1 Elm St", tenants: ["Ana"], currency: "USD", overdue: 1200,
              daysLate: 12, score: 72, level: "HIGH", reasons: [{ code: "overdue", text: "Rent 12 days overdue", weight: 42 }],
            },
          ])
        : json(404, {}),
    );
    renderIt(<LateRentPage />, fetchMock);
    expect(await screen.findByText("Rent 12 days overdue")).toBeInTheDocument();
    expect(screen.getByText("Offer a payment plan")).toBeInTheDocument();
  });
});

describe("payment plan", () => {
  it("lets the tenant agree to a proposed plan", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/accept") && init?.method === "POST") return json(200, { id: "p1", status: "ACTIVE" });
      if (url.endsWith("/v1/leases/l1/payment-plan"))
        return json(200, {
          id: "p1", leaseId: "l1", total: 900, currency: "USD", status: "PROPOSED", createdAt: "2026-12-01T00:00:00Z",
          installments: [{ due: "2027-01-01", amount: 450 }, { due: "2027-02-01", amount: 450 }],
        });
      return json(404, {});
    });
    renderIt(<PaymentPlanPanel leaseId="l1" currency="USD" canManage={false} isTenant />, fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "I agree to this plan" }));
    await vi.waitFor(() =>
      expect(fetchMock.mock.calls.some(([i, init]) => init?.method === "POST" && String(i).endsWith("/accept"))).toBe(true),
    );
  });
});
