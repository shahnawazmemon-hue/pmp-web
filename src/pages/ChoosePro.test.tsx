import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { ServiceRequest, WorkOrder } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { BillsPage } from "./BillsPage";
import { ChoosePro, TakeBack } from "./ChoosePro";
import { MaintenancePage } from "./MaintenancePage";
import { MyPros } from "./MyPros";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const membership = { orgId: "h1", orgName: "My home", role: "ADMIN" as const, kind: "HOUSEHOLD" as const };
const request = { id: "r1", propertyId: "p1", category: "PLUMBING", urgency: "ROUTINE", title: "Leaking tap", status: "OPEN", approval: "APPROVED" } as unknown as ServiceRequest;
const base = { trades: ["PLUMBING"], rating: null, ratingCount: 0, active: true, baseLatitude: 1, baseLongitude: 2, serviceRadiusKm: 50, email: null };
const vendors = [
  { ...base, id: "v1", name: "Fast Plumbing", phone: null, userSubject: "u1", licenseExpiresOn: "2099-01-01", insuranceExpiresOn: "2099-01-01" },
  { ...base, id: "v2", name: "Uncle Joe", phone: "+12175550100", userSubject: null },
  { ...base, id: "v3", name: "Sparks", trades: ["ELECTRICAL"], phone: null, userSubject: "u3" },
];
const pro = (providerId: string, businessName: string, vendorId?: string) =>
  ({ providerId, businessName, trades: ["PLUMBING"], distanceKm: 3.2, rating: null, ratingCount: 0, licensed: true, insured: true, vendorId });

const calls: { url: string; method: string; body: unknown }[] = [];
let offered = 2;

function renderIt(ui: React.ReactNode) {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const path = new URL(String(input), "http://x").pathname;
    if (init?.method && init.method !== "GET") calls.push({ url: path, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    if (path === "/v1/vendors") return init?.method === "POST" ? json(201, vendors[1]) : json(200, vendors);
    if (path === "/v1/house/pros") return json(200, [pro("m1", "Fast Plumbing", "v1"), pro("m2", "Market Plumbing")]);
    if (path === "/v1/house/pros/m2/add") return json(200, pro("m2", "Market Plumbing", "v9"));
    if (path === "/v1/service-requests/r1/offer-nearby") return json(200, { offered });
    if (path === "/v1/service-requests/r1/assign") return json(201, { id: "w1" });
    if (path === "/v1/service-requests/r1/take-back") return json(200, request);
    if (path === "/v1/properties") return json(200, [{ id: "p1", latitude: 39.7, longitude: -89.6, line1: "12 Elm St" }]);
    return json(200, []);
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={new ApiClient("", { token: () => "t", orgId: () => "h1" }, fetchMock)}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
          <MemoryRouter>{ui}</MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls.length = 0;
  offered = 2;
});
afterEach(() => vi.unstubAllGlobals());

describe("a homeowner's repair", () => {
  it("goes to one of their own pros, or they call the one who isn't in the app", async () => {
    renderIt(<ChoosePro request={request} orders={[]} />);
    const mine = await screen.findByRole("table", { name: "My pros" });
    expect(within(mine).queryByText("Sparks")).not.toBeInTheDocument();
    expect(within(mine).getByRole("link", { name: "Call +12175550100" })).toHaveAttribute("href", "tel:+12175550100");
    await userEvent.click(within(mine).getByRole("button", { name: "Send to them" }));
    await waitFor(() => expect(calls).toEqual([{ url: "/v1/service-requests/r1/assign", method: "POST", body: { vendorId: "v1" } }]));
  });

  it("goes to a pro from the open market, who becomes one of theirs", async () => {
    renderIt(<ChoosePro request={request} orders={[]} />);
    const market = await screen.findByRole("table", { name: "Open market" });
    await waitFor(() => expect(within(market).getAllByRole("row")).toHaveLength(1));
    await userEvent.click(within(market).getByRole("button", { name: "Send to them" }));
    await waitFor(() => expect(calls.map((c) => c.url)).toEqual(["/v1/house/pros/m2/add", "/v1/service-requests/r1/assign"]));
    expect(calls[1]!.body).toEqual({ vendorId: "v9" });
  });

  it("can be offered to everyone nearby, and says so when nobody can be asked", async () => {
    offered = 0;
    renderIt(<ChoosePro request={request} orders={[]} />);
    await userEvent.click(await screen.findByRole("button", { name: "Offer it to everyone nearby" }));
    expect(await screen.findByText(/Nobody nearby can be asked/)).toBeInTheDocument();
  });

  it("is taken back from a pro who doesn't come, but not once they started", async () => {
    const order = (status: string) => ({ id: "w1", vendorId: "v1", status }) as unknown as WorkOrder;
    renderIt(<><TakeBack requestId="r1" household orders={[order("ACCEPTED")]} /><TakeBack requestId="r2" household orders={[order("IN_PROGRESS")]} /></>);
    await userEvent.click(screen.getByRole("button", { name: "Take it back and choose someone else" }));
    await userEvent.type(screen.getByLabelText(/Why/), "Nobody came");
    await userEvent.click(screen.getByRole("button", { name: "Take it back" }));
    await waitFor(() => expect(calls[0]).toEqual({ url: "/v1/service-requests/r1/take-back", method: "POST", body: { reason: "Nobody came" } }));
  });
});

describe("a homeowner's pages", () => {
  it("have nothing to approve", async () => {
    renderIt(<><MaintenancePage /><BillsPage /></>);
    expect(await screen.findByText("Choose who comes")).toBeInTheDocument();
    expect(screen.getByText("Repair bills")).toBeInTheDocument();
    expect(screen.queryByText("Needs approval")).not.toBeInTheDocument();
    expect(screen.queryByText("To approve")).not.toBeInTheDocument();
  });

  it("keep someone they know with only a name and a phone number", async () => {
    renderIt(<MyPros />);
    await userEvent.click(await screen.findByRole("button", { name: "Add someone I know" }));
    await userEvent.type(screen.getByLabelText("Name"), "Uncle Joe");
    await userEvent.type(screen.getByLabelText("Phone"), "+12175550100");
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls[0]).toEqual({
      url: "/v1/vendors", method: "POST",
      body: { name: "Uncle Joe", trades: ["GENERAL"], phone: "+12175550100", baseLatitude: 39.7, baseLongitude: -89.6, serviceRadiusKm: 50 },
    }));
  });
});
