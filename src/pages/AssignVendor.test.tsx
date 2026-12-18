import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { AssignVendor } from "./RequestPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const vendor = (id: string, name: string) => ({ id, name, trades: ["PLUMBING"], rating: 4.9, ratingCount: 20, active: true });

describe("AssignVendor", () => {
  it("shows the best fit first, with the reasons", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      if (String(input).includes("/vendor-matches")) {
        return json(200, [
          { vendor: vendor("v1", "Good Plumbing"), distanceKm: 8, score: 0.87,
            reasons: ["8.0 km away", "took 9 of 10 offers", "has worked at this property before"] },
          { vendor: vendor("v2", "Near Plumbing"), distanceKm: 3, score: 0.57, reasons: ["3.0 km away", "no jobs of this kind here yet"] },
        ]);
      }
      return json(404, {});
    });
    const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
    const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ApiProvider client={client}>
            <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
              <AssignVendor requestId="r1" />
            </OrgContext.Provider>
          </ApiProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Best fit")).toBeInTheDocument();
    expect(screen.getByText("took 9 of 10 offers · has worked at this property before")).toBeInTheDocument();
    expect(screen.getByText("no jobs of this kind here yet")).toBeInTheDocument();
    expect(screen.getAllByRole("row")[0]).toHaveTextContent("Good Plumbing");
  });
});
