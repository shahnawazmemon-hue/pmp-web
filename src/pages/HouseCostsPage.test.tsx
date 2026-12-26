import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { AddCost, HouseCostsPage } from "./HouseCostsPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const membership = { orgId: "h1", orgName: "My home", role: "ADMIN" as const, kind: "HOUSEHOLD" as const };

function renderIt(ui: React.ReactNode, fetchMock: typeof fetch) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "h1" }, fetchMock);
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

const cost = {
  id: "c1", propertyId: "p1", category: "ELECTRICITY", payee: "City Power", amount: { amount: 128.4, currency: "USD" },
  billDate: "2026-12-10", dueOn: "2026-12-26", taxYear: 2026, source: "READ", usage: 640, usageUnit: "kWh",
};

afterEach(() => vi.unstubAllGlobals());

describe("HouseCostsPage", () => {
  it("shows what the house costs and marks a bill paid", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const path = new URL(String(input), "http://x").pathname;
      if (path === "/v1/house/summary")
        return json(200, { currency: "USD", thisMonth: 128.4, thisYear: 12063.4, utilitiesThisYear: 128.4, months: [], dueSoon: [], unpaid: 1 });
      if (path === "/v1/house/costs/c1/paid" && init?.method === "POST") return json(200, { ...cost, paidOn: "2026-12-21" });
      if (path === "/v1/house/costs") return json(200, [cost]);
      if (path === "/v1/house/recurring") return json(200, []);
      if (path === "/v1/home") return json(200, { roles: ["HOMEOWNER"], homeowner: { houseId: "p1" }, unavailable: [] });
      if (path === "/v1/assistant") return json(200, { enabled: false });
      return json(404, {});
    });
    renderIt(<HouseCostsPage />, fetchMock);
    expect(await screen.findByText("City Power")).toBeInTheDocument();
    expect(screen.getByText("$12,063.40")).toBeInTheDocument();
    expect(screen.getByText("Read from bill")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mark paid" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([i, init]) => init?.method === "POST" && String(i).endsWith("/v1/house/costs/c1/paid"))).toBe(true),
    );
  });

  it("reads a city's bill for several utilities in parts", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      const path = new URL(url, "http://x").pathname;
      if (path === "/v1/assistant") return json(200, { enabled: true });
      if (path === "/v1/documents/uploads") return json(201, { documentId: "d1", uploadUrl: "https://files.example/up", headers: {} });
      if (url === "https://files.example/up") return new Response(null, { status: 200 });
      if (path === "/v1/documents/d1/complete") return json(200, { id: "d1", status: "AVAILABLE", fileName: "city.pdf" });
      if (path === "/v1/assistant/read-house-bill")
        return json(200, {
          payee: "City of Springfield", category: "UTILITIES", total: { amount: 214.35, currency: "USD" }, billDate: "2026-12-10", notes: [], model: "m",
          parts: [
            { category: "ELECTRICITY", amount: 112.4, usage: 812, usageUnit: "kWh" },
            { category: "WATER", amount: 38.2, usage: 4100, usageUnit: "gallons" },
            { category: "SEWER_TRASH", amount: 31 },
            { category: "SEWER_TRASH", amount: 24.5 },
          ],
        });
      if (path === "/v1/house/costs" && init?.method === "POST") return json(200, { id: "c2" });
      return json(404, {});
    });
    vi.stubGlobal("fetch", fetchMock);
    renderIt(<AddCost houseId="p1" wait={1} />, fetchMock);
    await userEvent.upload(await screen.findByLabelText("Bill file"), new File(["%PDF"], "city.pdf", { type: "application/pdf" }));
    expect(await screen.findByDisplayValue("City of Springfield")).toBeInTheDocument();
    expect(screen.getByLabelText("Usage 2")).toHaveValue(4100);
    expect(screen.getByText("$8.25 left: fees, taxes or an earlier balance")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    const saved = () => fetchMock.mock.calls.find(([i, init]) => init?.method === "POST" && String(i).endsWith("/v1/house/costs"));
    await waitFor(() => expect(saved()).toBeTruthy());
    expect(JSON.parse(String(saved()![1]!.body))).toMatchObject({
      category: "UTILITIES", amount: 214.35, read: true,
      parts: [
        { category: "ELECTRICITY", amount: 112.4, usage: 812, usageUnit: "kWh" }, { category: "WATER", amount: 38.2, usage: 4100, usageUnit: "gallons" },
        { category: "SEWER_TRASH", amount: 31 }, { category: "SEWER_TRASH", amount: 24.5 },
      ],
    });
  });

  it("has the assistant fill in the lines from a bill chosen there", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      const path = new URL(url, "http://x").pathname;
      if (path === "/v1/assistant") return json(200, { enabled: true });
      if (path === "/v1/documents/uploads") return json(201, { documentId: "d1", uploadUrl: "https://files.example/up", headers: {} });
      if (url === "https://files.example/up") return new Response(null, { status: 200 });
      if (path === "/v1/documents/d1/complete") return json(200, { id: "d1", status: "AVAILABLE", fileName: "city.jpg" });
      if (path === "/v1/assistant/read-bill-parts")
        return json(200, { parts: [{ category: "ELECTRICITY", amount: 112.4, usage: 812, usageUnit: "kWh" }, { category: "WATER", amount: 38.2 }], notes: [] });
      return json(404, {});
    });
    vi.stubGlobal("fetch", fetchMock);
    renderIt(<AddCost houseId="p1" wait={1} />, fetchMock);
    await userEvent.click(screen.getByRole("button", { name: "Type it in" }));
    await userEvent.selectOptions(screen.getByLabelText("Kind"), "Several utilities on one bill");
    await userEvent.upload(await screen.findByLabelText("Bill for the lines"), new File(["x"], "city.jpg", { type: "image/jpeg" }));
    expect(await screen.findByText(/Filled in from your bill/)).toBeInTheDocument();
    expect(screen.getByLabelText("Amount 1")).toHaveValue(112.4);
    expect(screen.getByLabelText("Amount 2")).toHaveValue(38.2);
    expect(screen.getByRole("button", { name: "Fill these from the bill" })).toBeInTheDocument();
  });

  it("fills in a combined bill saved without its lines, from its own receipt", async () => {
    const city = { ...cost, id: "c9", category: "UTILITIES", payee: "City of Springfield", amount: { amount: 214.35, currency: "USD" }, documentId: "d9", usage: undefined, usageUnit: undefined };
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const path = new URL(String(input), "http://x").pathname;
      if (path === "/v1/assistant") return json(200, { enabled: true });
      if (path === "/v1/house/costs") return json(200, [city]);
      if (path === "/v1/assistant/read-bill-parts") return json(200, { parts: [{ category: "WATER", amount: 38.2, usage: 4100, usageUnit: "gallons" }], notes: [] });
      if (path === "/v1/house/costs/c9" && init?.method === "PUT") return json(200, city);
      if (path === "/v1/house/recurring") return json(200, []);
      return json(404, {});
    });
    renderIt(<HouseCostsPage />, fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Fill in its lines" }));
    expect(await screen.findByDisplayValue("38.2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save the lines" }));
    const put = () => fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    await waitFor(() => expect(put()).toBeTruthy());
    expect(JSON.parse(String(put()![1]!.body))).toMatchObject({
      category: "UTILITIES", amount: 214.35, documentId: "d9", parts: [{ category: "WATER", amount: 38.2, usage: 4100, usageUnit: "gallons" }],
    });
  });

  it("takes a typed combined bill, but not parts that come to more than it", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      new URL(String(input), "http://x").pathname === "/v1/assistant" ? json(200, { enabled: false }) : json(200, { id: "c3" }));
    renderIt(<AddCost houseId="p1" />, fetchMock);
    await userEvent.click(screen.getByRole("button", { name: "Type it in" }));
    await userEvent.selectOptions(screen.getByLabelText("Kind"), "Several utilities on one bill");
    await userEvent.type(screen.getByLabelText("Paid to"), "City of Springfield");
    await userEvent.type(screen.getByLabelText("Amount (USD)"), "100");
    await userEvent.type(screen.getByLabelText("Amount 1"), "120");
    expect(screen.getByText(/more than the bill's \$100.00/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Amount 1"));
    await userEvent.type(screen.getByLabelText("Amount 1"), "80");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post![1]!.body)).parts).toEqual([{ category: "ELECTRICITY", amount: 80 }]);
  });

  it("reads a bill into the form, and saves only what the homeowner confirms", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      const path = new URL(url, "http://x").pathname;
      if (path === "/v1/assistant") return json(200, { enabled: true });
      if (path === "/v1/documents/uploads")
        return json(201, { documentId: "d1", uploadUrl: "https://files.example/up", headers: {} });
      if (url === "https://files.example/up") return new Response(null, { status: 200 });
      if (path === "/v1/documents/d1/complete") return json(200, { id: "d1", status: "AVAILABLE", fileName: "stmt.pdf" });
      if (path === "/v1/assistant/read-house-bill")
        return json(200, {
          payee: "Lakeside Home Loans", category: "MORTGAGE", total: { amount: 1850, currency: "USD" }, billDate: "2026-12-01",
          dueDate: "2026-12-15", taxPart: { amount: 1210.55, currency: "USD" }, accountEnding: "5678", notes: [], model: "m",
        });
      if (path === "/v1/house/costs" && init?.method === "POST") return json(200, { id: "c2" });
      return json(404, {});
    });
    vi.stubGlobal("fetch", fetchMock);
    renderIt(<AddCost houseId="p1" wait={1} />, fetchMock);
    const input = await screen.findByLabelText("Bill file");
    await userEvent.upload(input, new File(["%PDF"], "stmt.pdf", { type: "application/pdf" }));
    expect(await screen.findByDisplayValue("Lakeside Home Loans")).toBeInTheDocument();
    expect(screen.getByDisplayValue("1210.55")).toBeInTheDocument();
    expect(screen.getByText(/Check every value before saving/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([i, init]) => init?.method === "POST" && String(i).endsWith("/v1/house/costs"))).toBe(true));
    const post = fetchMock.mock.calls.find(([i, init]) => init?.method === "POST" && String(i).endsWith("/v1/house/costs"));
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      category: "MORTGAGE", payee: "Lakeside Home Loans", amount: 1850, currency: "USD", billDate: "2026-12-01",
      dueOn: "2026-12-15", taxTag: "MORTGAGE_INTEREST", taxAmount: 1210.55, documentId: "d1", read: true,
      description: "Account ending 5678",
    });
  });
});
