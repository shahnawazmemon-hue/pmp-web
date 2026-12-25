import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { Translatable } from "../components/Translatable";
import { UnitForm } from "./UnitForm";
import { ReportRepair } from "./ReportRepair";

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

const post = (m: ReturnType<typeof vi.fn<typeof fetch>>, path: string) =>
  m.mock.calls.find(([i, init]) => init?.method === "POST" && String(i).includes(path));

describe("translation", () => {
  it("translates a message into the reader's chosen language, under the original", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/me/profile")) return json(200, { language: "es" });
      if (url.endsWith("/v1/assistant/translate")) return json(200, { text: "El plomero llega el martes.", from: "en", to: "es" });
      return json(404, {});
    });
    renderIt(<Translatable text="The plumber comes on Tuesday." />, fetchMock);
    await screen.findByRole("button", { name: "Translate" });
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([i]) => String(i).endsWith("/v1/me/profile"))).toBe(true));
    await new Promise((r) => setTimeout(r, 0));
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    expect(await screen.findByText("El plomero llega el martes.")).toBeInTheDocument();
    expect(JSON.parse(String(post(fetchMock, "/translate")?.[1]?.body))).toEqual({ text: "The plumber comes on Tuesday.", to: "es" });
  });
});

describe("rent suggestion", () => {
  it("suggests a rent from nearby listings, and fills it in when asked", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
      if (url.endsWith("/v1/assistant/suggest-rent"))
        return json(200, {
          currency: "USD", suggested: 1850, low: 1700, high: 1950, explanation: "Five nearby two-bedrooms ask 1,700 to 1,950.",
          comparables: [{ unitId: "x", title: "12 Elm St, Springfield", bedrooms: 2, areaSqFt: 900, askingRent: 1800, distanceKm: 1.2 }],
        });
      return json(404, {});
    });
    renderIt(<UnitForm propertyId="p1" onDone={() => {}} />, fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Suggest a rent" }));
    expect(await screen.findByText(/Suggested \$1,850.00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Use it" }));
    expect(screen.getByDisplayValue("1850")).toBeInTheDocument();
  });
});

describe("ReportRepair", () => {
  it("gives quick help first, and nothing is reported when that fixed it", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
      if (url.includes("/v1/reports/rent-roll")) return json(200, { rows: [{ propertyId: "p1", address: "12 Elm St" }] });
      if (url.endsWith("/v1/assistant/first-aid"))
        return json(200, {
          danger: false, steps: ["Find the breaker that's in the middle position.", "Push it off, then on."],
          oftenFixedWithoutVisit: true, trade: "ELECTRICAL", urgency: "ROUTINE",
        });
      return json(404, {});
    });
    renderIt(<ReportRepair onDone={() => {}} />, fetchMock);
    await userEvent.type(await screen.findByPlaceholderText("Kitchen sink is leaking"), "Half the kitchen lights are off");
    await userEvent.click(await screen.findByRole("button", { name: "Quick help first" }));
    expect(await screen.findByText(/breaker that's in the middle/)).toBeInTheDocument();
    expect(JSON.parse(String(post(fetchMock, "/first-aid")?.[1]?.body))).toMatchObject({ propertyId: "p1" });
    await userEvent.click(screen.getByRole("button", { name: "That fixed it" }));
    expect(screen.getByText(/Nothing was reported/)).toBeInTheDocument();
    expect(post(fetchMock, "/v1/service-requests")).toBeUndefined();
  });
});
