import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { FeesPanel, periodDays } from "./FeesPanel";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("FeesPanel", () => {
  it("counts whole UTC months and years", () => {
    const now = new Date("2026-01-15T03:00:00Z");
    expect(periodDays("month", now)).toEqual({ from: "2026-01-01", to: "2026-02-01" });
    expect(periodDays("lastMonth", now)).toEqual({ from: "2025-12-01", to: "2026-01-01" });
    expect(periodDays("year", now)).toEqual({ from: "2026-01-01", to: "2027-01-01" });
  });

  it("shows what the platform kept, per currency, for the period chosen", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).includes("/v1/marketplace/fees")
        ? json(200, [{ currency: "USD", payouts: 3, paid: 600, fees: 60 }])
        : json(404, { status: 404 }),
    );
    const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ApiProvider client={client}>
          <FeesPanel />
        </ApiProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByText("$60.00")).toBeInTheDocument();
    expect(screen.getByText("$600.00")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "This year" }));
    const { from, to } = periodDays("year");
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes(`from=${from}&to=${to}`))).toBe(true);
  });
});
