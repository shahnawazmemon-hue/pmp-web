import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { AssessmentPanel } from "./AssessmentPanel";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function renderPanel(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider
          value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}
        >
          <AssessmentPanel requestId="r1" canAsk />
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

const done = {
  requestId: "r1", status: "DONE", trade: "PLUMBING", urgency: "URGENT",
  summary: "Water is dripping from the trap under the kitchen sink.", likelyCause: "A loose slip nut.",
  safety: ["Keep the outlet under the sink dry"], tenantAdvice: "Put a bowl under the drip.",
  costLow: { amount: 120, currency: "USD" }, costHigh: { amount: 180, currency: "USD" },
  confidence: "MEDIUM", mediaCount: 3, requestedAt: "2026-12-16T10:00:00Z",
};

describe("AssessmentPanel", () => {
  it("shows the reading with safety first and the cost", async () => {
    renderPanel(vi.fn<typeof fetch>().mockResolvedValue(json(200, done)));
    expect(await screen.findByRole("alert")).toHaveTextContent("Keep the outlet under the sink dry");
    expect(screen.getByText("Water is dripping from the trap under the kitchen sink.")).toBeInTheDocument();
    expect(screen.getByText("Plumbing")).toBeInTheDocument();
    expect(screen.getByText("$120.00 – $180.00")).toBeInTheDocument();
  });

  it("asks for one when there is none", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) =>
      init?.method === "POST" ? json(202, { ...done, status: "PENDING", safety: [] }) : json(404, { status: 404 }),
    );
    renderPanel(fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Have the assistant read the photos" }));
    expect(await screen.findByText("Reading 3 pictures…")).toBeInTheDocument();
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([input, init]) => init?.method === "POST" && String(input).endsWith("/v1/service-requests/r1/assessment"))).toBe(true),
    );
  });
});
