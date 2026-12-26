import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { HouseInsights, HouseMonth } from "../api/house";
import { OrgContext } from "../org/OrgProvider";
import { chart, ticks, views } from "../lib/houseTrends";
import { SavingsPanel } from "./SavingsPanel";
import { TrendsPanel } from "./TrendsPanel";

const membership = { orgId: "h1", orgName: "My home", role: "ADMIN" as const, kind: "HOUSEHOLD" as const };

/** 24 months to December 2026. */
function months(of: (back: number) => HouseMonth["byCategory"]): HouseMonth[] {
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(2025, i, 1));
    return { month: d.toISOString().slice(0, 7), byCategory: of(23 - i) };
  });
}

function renderIt(ui: React.ReactNode, insights: Partial<HouseInsights>) {
  const body = { currency: "USD", months: months(() => ({})), trends: [], savings: { ideas: [], needs: [] }, ...insights };
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={new ApiClient("", { token: () => "t", orgId: () => "h1" }, fetchMock)}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>{ui}</OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe("trends", () => {
  it("sets the utilities against last year and shows everything in groups", async () => {
    renderIt(<TrendsPanel />, {
      months: months((back) => ({ ELECTRICITY: back < 12 ? 120 : 100, WATER: 50, MORTGAGE: 1850, ...(back === 0 ? { UTILITIES: 10 } : {}) })),
      trends: [{ kind: "ELECTRICITY", recent: 120, before: 100, percent: 20, against: "LAST_YEAR", summary: "Electricity: about $120 a bill lately, 20% more than the same months last year." }],
    });
    expect(await screen.findByLabelText("December 2026: A year earlier $150.00, Last 12 months $180.00")).toBeInTheDocument();
    expect(screen.getByText(/20% more than the same months last year/)).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Show"), "EVERYTHING");
    const december = screen.getByLabelText("December 2026: Utilities $180.00, Mortgage, insurance, tax, HOA $1,850.00, total $2,030.00");
    december.focus();
    expect(await screen.findByText("in all")).toBeInTheDocument();
    const row = within(screen.getByRole("table")).getByRole("row", { name: /December 2026/ });
    expect(within(row).getByText("$2,030.00")).toBeInTheDocument();
  });

  it("asks for a second month rather than draw one column", async () => {
    renderIt(<TrendsPanel />, { months: months((back) => (back === 0 ? { ELECTRICITY: 120, WATER: 70 } : {})) });
    expect(await screen.findByText(/One month of bills so far/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("offers only what has two months, and leaves last year out when there is none", () => {
    const m = months((back) => (back < 3 ? { WATER: 40, ...(back === 0 ? { REPAIR: 300 } : {}) } : {}));
    expect(views(m).map((v) => v.value)).toEqual(["UTILITIES", "EVERYTHING", "WATER"]);
    expect(chart(m, "WATER").series).toHaveLength(1);
    expect(chart(m, "WATER").months[11]).toBe("2026-12");
    expect(chart(m, "EVERYTHING").series.map((s) => s.key)).toEqual(["utilities", "work"]);
  });

  it("has clean steps on its axis", () => {
    expect(ticks(180)).toEqual([0, 50, 100, 150, 200]);
    expect(ticks(2030)).toEqual([0, 1000, 2000, 3000]);
    expect(ticks(0)).toEqual([0, 1]);
  });
});

describe("ways to save", () => {
  it("gives a figure with its source, and none where there isn't one", async () => {
    renderIt(<SavingsPanel />, {
      savings: {
        low: 376, high: 690, needs: ["Add your gas bills."],
        ideas: [
          { title: "A heat pump water heater", detail: "Yours is 14.", low: 376, high: 630, source: "ENERGY STAR", sourceUrl: "https://www.energystar.gov/x" },
          { title: "Check for leaks", detail: "Watch the meter.", low: 0, high: 60, source: "EPA WaterSense, leaks", sourceUrl: "https://www.epa.gov/watersense/fix-leak-week" },
          { title: "Your furnace is past its usual life", detail: "Have it serviced." },
        ],
      },
    });
    expect(await screen.findByText("$376 to $690 a year")).toBeInTheDocument();
    expect(screen.getByText("$376 to $630 a year")).toBeInTheDocument();
    expect(screen.getByText("Up to $60 a year")).toBeInTheDocument();
    expect(screen.getAllByText(/a year$/)).toHaveLength(3);
    expect(screen.getByRole("link", { name: "ENERGY STAR" })).toHaveAttribute("href", "https://www.energystar.gov/x");
    expect(screen.getByText("Add your gas bills.")).toBeInTheDocument();
  });
});
