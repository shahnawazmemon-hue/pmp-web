import { describe, expect, it, vi, type Mock } from "vitest";
import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { AuthContext, type AuthContextProps } from "react-oidc-context";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { Role } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { NewLeasePage, defaultTerm } from "./NewLeasePage";
import { NewPropertyPage } from "./NewPropertyPage";
import { TeamPage } from "./TeamPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Answers GETs from {@code routes} (by path), records every call; POSTs answer {@code created}. */
function api(routes: Record<string, unknown>, created: unknown = {}) {
  return vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = new URL(String(input), "http://x");
    if ((init?.method ?? "GET") !== "GET") return json(201, created);
    const body = routes[url.pathname];
    return body === undefined ? json(404, { status: 404 }) : json(200, body);
  });
}

function renderAt(fetchMock: Mock<typeof fetch>, path: string, page: ReactNode, role: Role = "MANAGER") {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role };
  const auth = { user: { profile: { sub: "me" } } } as unknown as AuthContextProps;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <AuthContext.Provider value={auth}>
          <OrgContext.Provider
            value={{
              org: membership,
              memberships: [membership],
              switchTo: () => {},
              isStaff: role !== "MEMBER",
              canManage: role === "ADMIN" || role === "MANAGER",
            }}
          >
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                {/* The page at its own path: "/leases/new" must win over "/leases/:id" */}
                <Route path={path.split("?")[0]} element={page} />
                <Route path="/leases/:id" element={<p>Lease page</p>} />
                <Route path="/properties/:id" element={<p>Property page</p>} />
              </Routes>
            </MemoryRouter>
          </OrgContext.Provider>
        </AuthContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

function sent(fetchMock: Mock<typeof fetch>, path: string): unknown {
  const call = fetchMock.mock.calls.find(([input, init]) => init?.method === "POST" && String(input).startsWith(path));
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
}

const members = [
  { subject: "t1", role: "MEMBER", email: "tenant1@example.com", joinedAt: "2027-01-01T00:00:00Z", invitedBy: "me" },
  { subject: "me", role: "MANAGER", email: "manager@example.com", joinedAt: "2026-01-01T00:00:00Z", invitedBy: null },
];

describe("defaultTerm", () => {
  it("starts on the first of next month and lasts a year", () => {
    expect(defaultTerm(new Date(2027, 2, 14))).toEqual(["2027-04-01", "2028-03-31"]);
    expect(defaultTerm(new Date(2027, 11, 31))).toEqual(["2028-01-01", "2028-12-31"]);
  });
});

describe("NewLeasePage", () => {
  it("saves a draft for the unit it was opened for, with the people picked", async () => {
    const fetchMock = api(
      {
        "/v1/properties": [{ id: "p1", line1: "233 S Wacker Dr", city: "Chicago", latitude: 41.87, longitude: -87.63 }],
        "/v1/properties/p1/occupancy": [
          { unitId: "u1", label: "1A", status: "VACANT", leaseId: null, leaseEnds: null, moveOutDate: null },
          { unitId: "u2", label: "1B", status: "OCCUPIED", leaseId: "l9", leaseEnds: "2027-06-30", moveOutDate: null },
        ],
        "/v1/organization/members": members,
      },
      { id: "l1" },
    );
    renderAt(fetchMock, "/leases/new?propertyId=p1&unitId=u1", <NewLeasePage />);

    const save = await screen.findByRole("button", { name: "Save draft" });
    expect(save).toBeDisabled();
    await screen.findByRole("option", { name: "tenant1@example.com" });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Person 1" }), "t1");
    await userEvent.type(screen.getByLabelText("Monthly rent (USD)"), "1850");
    await userEvent.type(screen.getByLabelText("Deposit (USD)"), "1850.00");
    await userEvent.click(save);

    expect(await screen.findByText("Lease page")).toBeInTheDocument();
    expect(sent(fetchMock, "/v1/leases")).toMatchObject({
      propertyId: "p1",
      unitId: "u1",
      monthlyRent: "1850",
      securityDeposit: "1850.00",
      currency: "USD",
      dueDay: 1,
      parties: [{ subject: "t1", email: "tenant1@example.com", role: "PRIMARY" }],
    });
  });
});

describe("NewPropertyPage", () => {
  it("walks through address, units and review, and refuses a unit twice", async () => {
    const fetchMock = api({}, { id: "p7" });
    renderAt(fetchMock, "/properties/new", <NewPropertyPage />);
    const proceed = () => screen.getByRole("button", { name: "Continue" });
    expect(proceed()).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Street address"), "1060 W Addison St");
    await userEvent.type(screen.getByLabelText("City"), "Chicago");
    await userEvent.type(screen.getByLabelText(/^Latitude/), "41.9484");
    expect(proceed()).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/^Longitude/), "-87.6553");
    await userEvent.click(proceed());

    await userEvent.type(screen.getByLabelText(/^Unit labels/), "1A, 1B, 1a");
    expect(screen.getByText("“1a” is there twice.")).toBeInTheDocument();
    expect(proceed()).toBeDisabled();
    await userEvent.clear(screen.getByLabelText(/^Unit labels/));
    await userEvent.type(screen.getByLabelText(/^Unit labels/), "1A\n1B");
    await userEvent.click(proceed());

    expect(screen.getByText("1A, 1B")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add property" }));
    expect(await screen.findByText("Property page")).toBeInTheDocument();
    expect(sent(fetchMock, "/v1/properties")).toMatchObject({
      line1: "1060 W Addison St",
      countryCode: "US",
      latitude: 41.9484,
      longitude: -87.6553,
      units: ["1A", "1B"],
    });
  });
});

describe("TeamPage", () => {
  it("lets a manager invite staff or members to the team, never managers", async () => {
    const fetchMock = api({ "/v1/organization/members": members, "/v1/organization/invitations": [] });
    renderAt(fetchMock, "/team", <TeamPage />);
    await userEvent.selectOptions(await screen.findByLabelText("Who"), "TEAM");
    const joinsAs = await screen.findByLabelText(/^Joins as/);
    expect([...(joinsAs as HTMLSelectElement).options].map((o) => o.value)).toEqual(["MEMBER", "STAFF"]);

    await userEvent.type(screen.getByLabelText("Email"), "plumber@example.com");
    await userEvent.selectOptions(joinsAs, "MEMBER");
    await userEvent.click(screen.getByRole("button", { name: "Send invitation" }));
    await waitFor(() =>
      expect(sent(fetchMock, "/v1/organization/invitations")).toEqual({ email: "plumber@example.com", role: "MEMBER", purpose: "TEAM" }),
    );
    expect(await screen.findByText(/Sent to plumber@example.com/)).toBeInTheDocument();
    expect(screen.getByText("(you)")).toBeInTheDocument();
  });

  it("gives a code for a tenant when there is no email address", async () => {
    const fetchMock = api({ "/v1/organization/members": members, "/v1/organization/invitations": [] },
      { invitation: { id: "i1", role: "MEMBER", purpose: "TENANT" }, token: "tok", code: "K7MQ-4XRP" });
    renderAt(fetchMock, "/team", <TeamPage />);
    expect(screen.queryByLabelText(/^Joins as/)).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Get a code" }));
    await waitFor(() => expect(sent(fetchMock, "/v1/organization/invitations")).toEqual({ purpose: "TENANT" }));
    expect(await screen.findByText("K7MQ-4XRP")).toBeInTheDocument();
  });
});
