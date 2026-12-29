import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { MyPropertiesPage } from "./MyPropertiesPage";
import { OwnerPayoutsPage } from "./OwnerPayoutsPage";
import { Owner1099Report } from "./TaxReports";

function json(status: number, body: unknown) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const line = {
  propertyId: "p1", address: "12 Elm St, Springfield", keptBefore: 0, collected: 4000, collectedEarlier: 0, repairs: 500, repairsEarlier: 0,
  feePercent: 8, fee: 320, adjustments: -120, keptAfter: 180, toOwners: 2880, unassigned: 0, billsWaiting: 450,
  shares: [{ owner: "ann", percent: 60, amount: 1728 }, { owner: "bob", percent: 40, amount: 1152 }], notes: [{ note: "Insurance", amount: -120 }],
};
const run = {
  id: null, from: "2026-11-01", through: "2026-11-30", total: 2880, fees: 320, properties: [line],
  owners: [{ owner: "ann", amount: 1728 }, { owner: "bob", amount: 1152 }],
};
const overview = {
  lastThrough: null, suggestedThrough: "2026-11-30", owed: 500,
  owners: [
    { owner: "ann", properties: 1, balance: 500, paying: 0, payoutAccount: true },
    { owner: "bob", properties: 1, balance: 0, paying: 200, payoutAccount: false },
  ],
  adjustments: [], payments: [{ id: "y1", owner: "bob", amount: 200, status: "PAYING", method: "PAYOUT", createdAt: "2026-12-01T10:00:00Z" }],
};

let answers: Record<string, (body?: unknown) => Response>;
const calls: { path: string; method: string; body: unknown }[] = [];

function renderIt(ui: React.ReactNode, manager = true) {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const path = new URL(String(input), "http://x").pathname;
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== "GET") calls.push({ path, method, body });
    return (answers[`${method} ${path}`] ?? (() => json(200, [])))(body);
  });
  const membership = { orgId: "o1", orgName: "Lakeview", role: manager ? ("MANAGER" as const) : ("MEMBER" as const) };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={new ApiClient("", { token: () => "t", orgId: () => "o1" }, fetchMock)}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: manager, canManage: manager }}>
          <MemoryRouter>{ui}</MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls.length = 0;
  answers = {
    "GET /v1/owner-accounts": () => json(200, overview),
    "GET /v1/owner-runs/preview": () => json(200, run),
    "GET /v1/owner-terms": () => json(200, [
      { propertyId: "p1", address: "12 Elm St, Springfield", feePercent: 8, feeMonthly: 0, reserve: 180, kept: 0, ownedPercent: 100 },
      { propertyId: "p2", address: "9 Oak Ave, Springfield", feePercent: 0, feeMonthly: 0, reserve: 0, kept: 0, ownedPercent: 50 },
    ]),
    "GET /v1/organization/members": () => json(200, [{ subject: "ann", email: "ann@example.com" }]),
  };
});
afterEach(() => vi.unstubAllGlobals());

describe("owner payouts", () => {
  it("approves only the figures shown, after a second click", async () => {
    answers["POST /v1/owner-runs"] = () => json(201, { ...run, id: "r1" });
    renderIt(<OwnerPayoutsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Details" }));
    expect(screen.getByText("Insurance")).toBeInTheDocument();
    expect(screen.getByText("ann@example.com, 60%")).toBeInTheDocument();
    expect(screen.getByText("$450.00 in unpaid bills")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Approve statements" }));
    expect(calls).toHaveLength(0);
    expect(screen.getByText(/Approve \$2,880.00 to 2 owners/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Yes, approve" }));
    await waitFor(() => expect(calls[0]).toEqual({ path: "/v1/owner-runs", method: "POST", body: { through: "2026-11-30", expectedTotal: "2880.00" } }));
  });

  it("says so when the figures moved", async () => {
    answers["POST /v1/owner-runs"] = () => json(409, { detail: "The figures changed while you were looking.", code: "owner-run.changed" });
    renderIt(<OwnerPayoutsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Approve statements" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, approve" }));
    expect(await screen.findByText("The figures changed while you were looking.")).toBeInTheDocument();
  });

  it("pays a balance into the bank, or records a check", async () => {
    answers["POST /v1/owner-payments"] = () => json(201, {});
    renderIt(<OwnerPayoutsPage />);
    const pay = await screen.findByRole("button", { name: "Pay ann@example.com" });
    expect(screen.queryByRole("button", { name: "Pay bob" })).not.toBeInTheDocument(); // nothing owed
    await userEvent.click(pay);
    await userEvent.click(screen.getByRole("button", { name: "Pay $500.00" }));
    await waitFor(() => expect(calls[0]?.body).toEqual({ owner: "ann", method: "PAYOUT", amount: "500.00" }));
    await userEvent.click(await screen.findByRole("button", { name: "Pay ann@example.com" }));
    await userEvent.selectOptions(screen.getByLabelText("How"), "CHECK");
    await userEvent.type(screen.getByLabelText("Check number or reference"), "1042");
    await userEvent.click(screen.getByRole("button", { name: "Record the payment" }));
    await waitFor(() => expect(calls[1]?.body).toMatchObject({ method: "CHECK", reference: "1042", amount: "500.00" }));
    await userEvent.click(screen.getByRole("button", { name: "Call off" }));
    await waitFor(() => expect(calls[2]?.path).toBe("/v1/owner-payments/y1/cancel"));
  });

  it("sets fees for every property at once, and takes a line off", async () => {
    renderIt(<OwnerPayoutsPage />);
    await userEvent.click((await screen.findAllByRole("button", { name: "Change" }))[0]!);
    const percent = screen.getByLabelText("Fee (% of rent)");
    await userEvent.clear(percent);
    await userEvent.type(percent, "9.5");
    await userEvent.click(screen.getByLabelText("The same for all 2 properties"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls[0]?.body).toEqual({ propertyIds: ["p1", "p2"], feePercent: "9.50", feeMonthly: "0.00", reserve: "180.00" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a line" }));
    await userEvent.type(screen.getByLabelText("Amount ($)"), "120");
    await userEvent.type(screen.getByLabelText("What for"), "Insurance");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(calls[1]?.body).toEqual({ propertyId: "p1", amount: "-120.00", note: "Insurance" }));
  });

  it("is for managers", () => {
    renderIt(<OwnerPayoutsPage />, false);
    expect(screen.getByText("Only managers pay owners.")).toBeInTheDocument();
  });
});

describe("an owner's own page", () => {
  const account = { balance: 1728, paying: 0, payoutAccount: false, statements: [{ runId: "r1", from: "2026-11-01", through: "2026-11-30", amount: 1728 }], payments: [] };

  it("shows how a statement adds up, and names nobody else", async () => {
    answers["GET /v1/me/owner-account"] = () => json(200, account);
    answers["GET /v1/me/payout-account"] = () => json(404, {});
    answers["GET /v1/reports/owner-payout-statement"] = () =>
      json(200, { runId: "r1", owner: "ann", from: run.from, through: run.through, amount: 1728, properties: [{ ...line, shares: [line.shares[0]], unassigned: null }] });
    renderIt(<MyPropertiesPage />, false);
    await userEvent.click(await screen.findByRole("button", { name: "How it adds up" }));
    const table = within((await screen.findByText("Yours, 60%")).closest("table")!);
    expect(table.getByText("-$320.00")).toBeInTheDocument();
    expect(table.getByText("$1,728.00")).toBeInTheDocument();
    expect(screen.queryByText(/bob/)).not.toBeInTheDocument();
  });

  it("adds a bank account on the provider's page, then chooses it", async () => {
    answers["GET /v1/me/owner-account"] = () => json(200, account);
    answers["GET /v1/me/payout-account"] = () => json(404, {});
    answers["POST /v1/me/payment-methods/setup"] = () => json(200, { provider: "stripe", url: "https://connect.stripe.com/x", account: "acct_1" });
    answers["POST /v1/me/payment-methods"] = () => json(201, { id: "m1", type: "ACH", label: "Chase 6789", canReceive: true });
    answers["PUT /v1/me/payout-account"] = () => json(200, {});
    renderIt(<MyPropertiesPage />, false);
    await userEvent.click(await screen.findByRole("button", { name: "Add a bank account" }));
    expect(await screen.findByRole("link", { name: "Open the payment provider's page" })).toHaveAttribute("href", "https://connect.stripe.com/x");
    await userEvent.click(screen.getByRole("button", { name: "I've finished there" }));
    await waitFor(() => expect(calls.slice(1).map((c) => [c.path, c.body])).toEqual([
      ["/v1/me/payment-methods", { type: "ACH", providerToken: "acct_1" }],
      ["/v1/me/payout-account", { methodId: "m1" }],
    ]));
  });
});

describe("1099s for owners", () => {
  it("says when the year isn't complete, and keeps W-9 details", async () => {
    answers["GET /v1/reports/owner-1099"] = () =>
      json(200, {
        year: 2026, yearOver: false, through: "2026-11-30", complete: false, limit: 2000, limitSure: true, dueOn: "2027-02-01", filePaperBy: "2027-03-01",
        fileOnlineBy: "2027-03-31", toSend: 1, toReport: 2400, owners: [{ owner: "ann", collected: 2400, status: "NEEDS_W9" }],
      });
    answers["PUT /v1/owner-tax"] = () => json(200, {});
    renderIt(<Owner1099Report />);
    expect(await screen.findByText(/Counted to Nov 30, 2026/)).toBeInTheDocument();
    expect(screen.getByText("Send a 1099: W-9 missing")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "W-9 details" }));
    await userEvent.type(screen.getByLabelText("Legal name on the W-9"), "Ann Lee");
    await userEvent.selectOptions(screen.getByLabelText("Taxed as"), "INDIVIDUAL");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls[0]).toEqual({ path: "/v1/owner-tax", method: "PUT", body: { owner: "ann", legalName: "Ann Lee", classification: "INDIVIDUAL" } }));
  });
});
