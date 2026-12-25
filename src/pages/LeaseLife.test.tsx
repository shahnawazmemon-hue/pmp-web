import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { AuthContext, type AuthContextProps } from "react-oidc-context";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { Lease } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { LateFeeSettings } from "./LateFeeSettings";
import { LeaseActions, aYearMore } from "./LeaseActions";
import { NotificationSettingsPanel } from "./NotificationSettingsPanel";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function renderIt(ui: React.ReactNode, fetchMock: typeof fetch, isStaff = true) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: isStaff ? ("MANAGER" as const) : ("MEMBER" as const) };
  const auth = { user: { profile: { sub: "me", email: "me@example.com" } } } as unknown as AuthContextProps;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <AuthContext.Provider value={auth}>
          <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff, canManage: isStaff }}>
            <MemoryRouter>{ui}</MemoryRouter>
          </OrgContext.Provider>
        </AuthContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

const sent = (m: ReturnType<typeof vi.fn<typeof fetch>>, method: string) => {
  const call = m.mock.calls.find(([, init]) => init?.method === method);
  return { url: String(call?.[0]), body: JSON.parse(String(call?.[1]?.body)) };
};

const LEASE: Lease = {
  id: "l1", propertyId: "p1", unitId: null, status: "ACTIVE", startDate: "2026-07-01", endDate: "2099-06-30",
  monthlyRent: { amount: 1500, currency: "USD" }, dueDay: 1, securityDeposit: { amount: 1500, currency: "USD" }, parties: [],
  moveOutDate: null, endedOn: null, endReason: null, renewalOf: null,
};

afterEach(() => vi.restoreAllMocks());

describe("what happens to a lease next", () => {
  it("adds a year, also from February 29", () => {
    expect(aYearMore("2027-06-30")).toBe("2028-06-30");
    expect(aYearMore("2028-02-29")).toBe("2029-02-28");
  });

  it("drafts a renewal with a new rent", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => json(201, { ...LEASE, id: "l2", status: "DRAFT" }));
    renderIt(<LeaseActions lease={LEASE} canManage />, fetchMock);
    await userEvent.click(screen.getByRole("button", { name: "Renew" }));
    const rent = screen.getByLabelText("Monthly rent (USD)");
    await userEvent.clear(rent);
    await userEvent.type(rent, "1575");
    await userEvent.click(screen.getByRole("button", { name: "Draft the renewal" }));
    expect(sent(fetchMock, "POST")).toEqual({ url: "/v1/leases/l1/renew", body: { endDate: "2100-06-30", monthlyRent: "1575" } });
  });

  it("asks before giving notice, and a tenant can do only that", async () => {
    const ask = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => json(200, { ...LEASE, moveOutDate: "2099-06-30" }));
    renderIt(<LeaseActions lease={LEASE} canManage={false} />, fetchMock, false);
    expect(screen.queryByRole("button", { name: "Renew" })).toBeNull();
    expect(screen.queryByRole("button", { name: "End the lease" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Give notice to move out" }));
    await userEvent.click(screen.getByRole("button", { name: "Give notice" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Give notice" }));
    expect(ask).toHaveBeenCalledTimes(2);
    expect(sent(fetchMock, "POST")).toEqual({ url: "/v1/leases/l1/notice", body: { moveOutDate: "2099-06-30" } });
  });
});

describe("late fee", () => {
  it("is none until it is set", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_u, init) =>
      init?.method === "PUT" ? json(200, JSON.parse(String(init.body))) : json(404, { status: 404 }));
    renderIt(<LateFeeSettings />, fetchMock);
    expect(await screen.findByText("None: late rent is not charged extra.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Set a late fee" }));
    await userEvent.selectOptions(screen.getByLabelText("Kind"), "PERCENT");
    await userEvent.type(screen.getByLabelText("Percent"), "5");
    await userEvent.type(screen.getByLabelText("At most (USD, optional)"), "75");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("5% of the rent, at most $75.00, once for each late month, after 5 days of grace.")).toBeInTheDocument();
    expect(sent(fetchMock, "PUT").body).toEqual({
      graceDays: 5, type: "PERCENT", flatAmount: null, percent: 5, maxAmount: { amount: 75, currency: "USD" }, currency: "USD",
    });
  });
});

describe("what reaches me", () => {
  it("starts from the account's email, and keeps what this page doesn't show", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_u, init) =>
      init?.method === "PUT"
        ? json(200, JSON.parse(String(init.body)))
        : json(200, { email: null, phone: "+13125550100", timeZone: "America/Chicago", quietStart: "22:00:00", quietEnd: "07:00:00", muted: [], pushEnabled: true, onCall: false }));
    renderIt(<NotificationSettingsPanel />, fetchMock);
    await userEvent.type(await screen.findByRole("textbox"), "me@example.com");
    expect(screen.getByLabelText("Quiet from")).toHaveValue("22:00");
    await userEvent.click(screen.getByLabelText("News about the product"));
    await userEvent.click(screen.getByLabelText(/I'm on call/));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(sent(fetchMock, "PUT").body).toEqual({
      email: "me@example.com", phone: "+13125550100", timeZone: "America/Chicago", quietStart: "22:00", quietEnd: "07:00",
      muted: ["PRODUCT"], pushEnabled: true, onCall: true,
    });
  });

  it("doesn't offer tenants to be on call", async () => {
    renderIt(<NotificationSettingsPanel />, vi.fn<typeof fetch>().mockImplementation(async () => json(404, {})), false);
    expect(await screen.findByRole("textbox")).toHaveValue("me@example.com");
    expect(screen.queryByLabelText(/on call/)).toBeNull();
  });
});
