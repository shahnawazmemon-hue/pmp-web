import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { ReportsPage } from "./ReportsPage";
import { defaultTaxYear, ScheduleEReport, Vendor1099Report } from "./TaxReports";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const year = defaultTaxYear();
const form = {
  year, yearOver: false, owner: null, rents: 24000, expenses: 14300, net: 9700, notes: ["Money received and paid in the year."],
  properties: [{
    propertyId: "p1", address: "12 Elm St, Springfield", share: 100, daysRented: 300, rents: 24000,
    expenses: [{ number: 12, name: "Mortgage interest paid to banks", amount: 6000 }, { number: 14, name: "Repairs", amount: 8300 }],
    totalExpenses: 14300, net: 9700, large: [{ billId: "b1", vendor: "Roofers", paidOn: `${year}-03-01`, amount: 8000 }],
    missing: ["Insurance", "Depreciation"],
  }],
};
const vendor = { name: "", legalName: null, classification: null, address: null, w9ReceivedOn: null, paid: 0, byCard: 0, reportable: 0 };
const vendors = {
  year, yearOver: false, limit: 2000, limitSure: true, dueOn: "2027-02-01", toSend: 1, toReport: 2200,
  vendors: [
    { ...vendor, vendorId: "v1", name: "Joe Plumbing", paid: 2200, reportable: 2200, status: "NEEDS_W9" },
    { ...vendor, vendorId: "v2", name: "Roofers", paid: 8000, byCard: 8000, status: "BY_CARD" },
  ],
};

const calls: { url: string; method: string; body: unknown }[] = [];

function renderIt(ui: React.ReactNode, staff = true) {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const path = new URL(String(input), "http://x").pathname;
    if (init?.method && init.method !== "GET") calls.push({ url: path, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    if (path === "/v1/reports/schedule-e") return json(200, form);
    if (path === "/v1/reports/vendor-1099") return json(200, vendors);
    if (path === "/v1/properties") return json(200, [{ id: "p1", line1: "12 Elm St" }]);
    if (path === "/v1/reports/owner-statement") return json(200, { properties: [], income: 0, expenses: 0, net: 0, collected: 0, distributions: 0 });
    return json(200, []);
  });
  const membership = { orgId: "o1", orgName: "Lakeview", role: staff ? ("MANAGER" as const) : ("MEMBER" as const) };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={new ApiClient("", { token: () => "t", orgId: () => "o1" }, fetchMock)}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: staff, canManage: staff }}>
          <MemoryRouter>{ui}</MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls.length = 0;
});

describe("Schedule E", () => {
  it("shows each line, what is missing and what may be an improvement", async () => {
    renderIt(<ScheduleEReport />);
    const home = await screen.findByRole("region", { name: "12 Elm St, Springfield" });
    expect(within(home).getByText("Mortgage interest paid to banks")).toBeInTheDocument();
    expect(within(home).getByText("$14,300.00")).toBeInTheDocument();
    expect(within(home).getByText("Nothing recorded for: Insurance, Depreciation.")).toBeInTheDocument();
    expect(within(home).getByText(/Repair or improvement\?.*Roofers, \$8,000.00/)).toBeInTheDocument();
  });

  it("takes a cost that was never a repair bill", async () => {
    renderIt(<ScheduleEReport />);
    const home = await screen.findByRole("region", { name: "12 Elm St, Springfield" });
    await userEvent.click(within(home).getByRole("button", { name: "Add a cost" }));
    await userEvent.selectOptions(screen.getByLabelText("Kind"), "INSURANCE");
    await userEvent.type(screen.getByLabelText("Paid to"), "Prairie Insurance");
    await userEvent.type(screen.getByLabelText("Amount ($)"), "912.5");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ url: "/v1/expenses", method: "POST", body: { propertyId: "p1", line: "INSURANCE", payee: "Prairie Insurance", amount: "912.50" } });
  });

  it("is there for owners, without the vendors or the costs behind it", async () => {
    renderIt(<ReportsPage />, false);
    expect(screen.queryByRole("tab", { name: "Taxes: vendor 1099s" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Taxes: Schedule E" }));
    expect(await screen.findByRole("region", { name: "12 Elm St, Springfield" })).toBeInTheDocument();
    expect(screen.queryByText(/Other costs in/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a cost" })).not.toBeInTheDocument();
  });
});

describe("1099s", () => {
  it("says who needs one, and records what the W-9 says", async () => {
    renderIt(<Vendor1099Report />);
    expect(await screen.findByText("Send a 1099: W-9 missing")).toBeInTheDocument();
    expect(screen.getByText("Not needed: paid by card")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "W-9 details" })[0]!);
    await userEvent.type(screen.getByLabelText("Legal name on the W-9"), "Joseph Smith");
    await userEvent.selectOptions(screen.getByLabelText("Taxed as"), "INDIVIDUAL");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls[0]).toEqual({ url: "/v1/vendors/v1/tax", method: "PUT", body: { legalName: "Joseph Smith", classification: "INDIVIDUAL" } }));
  });

  it("is about last year until the end of April", () => {
    expect(defaultTaxYear(new Date(2027, 3, 30))).toBe(2026);
    expect(defaultTaxYear(new Date(2027, 4, 1))).toBe(2027);
  });
});
