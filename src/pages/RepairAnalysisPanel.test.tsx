import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { RecentAnalyses, RepairAnalysisPanel } from "./RepairAnalysisPanel";
import { RequestPage } from "./RequestPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const analysis = {
  requestId: "r1", workOrderId: "w1", propertyId: "p1", title: "Leak under the sink", trade: "PLUMBING", headline: "QUESTION",
  summary: "The trap leaked and was replaced. It cost more than quoted.", advice: "Check under the sink again in a week.",
  ask: "What took longer than planned?", price: { verdict: "ABOVE_QUOTE", note: "Above the quote the job was given at.", billed: 420, currency: "USD" },
  photos: { verdict: "LOOKS_DONE", findings: ["A new trap is fitted"], before: 1, after: 2 }, history: { count: 3, spent: 900 },
  hoursToFix: 30, model: "m", analysedAt: "2026-12-26T02:00:00Z",
};
const request = { id: "r1", propertyId: "p1", category: "PLUMBING", urgency: "URGENT", title: "Leak under the sink", status: "COMPLETED", approval: "APPROVED", createdAt: "2026-12-24T02:00:00Z", reportedBy: "t" };

function renderIt(ui: React.ReactNode, { found = true, staff = true, status = 200, roles = ["STAFF"] } = {}) {
  let made = found;
  const calls: string[] = [];
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const path = new URL(String(input), "http://x").pathname;
    if (path === "/v1/service-requests/r1/analysis") {
      if (init?.method === "POST") {
        calls.push(path);
        made = true;
      }
      if (status !== 200) return json(status, { detail: "No" });
      return made ? json(200, analysis) : new Response(null, { status: 204 });
    }
    if (path === "/v1/repair-analyses") return json(200, [analysis]);
    if (path === "/v1/service-requests/r1") return json(200, request);
    if (path === "/v1/assistant") return json(200, { enabled: true });
    if (path === "/v1/home") return json(200, { roles, unavailable: [] });
    if (path === "/v1/service-requests/r1/assessment") return json(404, {});
    if (path === "/v1/reports/rent-roll" || path === "/v1/vendors") return json(staff ? 200 : 403, staff ? [] : {});
    return json(200, []);
  });
  const membership = { orgId: "o1", orgName: "Lakeview", role: staff ? ("MANAGER" as const) : ("MEMBER" as const) };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={new ApiClient("", { token: () => "t", orgId: () => "o1" }, fetchMock)}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: staff, canManage: staff }}>{ui}</OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return calls;
}

describe("a finished repair's analysis", () => {
  it("says what was done, whether the price is fair, and what to ask", async () => {
    renderIt(<RepairAnalysisPanel requestId="r1" finished canAsk />);
    expect(await screen.findByText("Worth a question")).toBeInTheDocument();
    expect(screen.getByText(/The trap leaked and was replaced/)).toBeInTheDocument();
    expect(screen.getByText("Above the quote")).toBeInTheDocument();
    expect(screen.getByText("They show it fixed")).toBeInTheDocument();
    expect(screen.getByText("3 plumbing repairs here in two years, $900.00 in all")).toBeInTheDocument();
    expect(screen.getByText("“What took longer than planned?”")).toBeInTheDocument();
  });

  it("can be asked for when the repair was finished before this existed", async () => {
    const calls = renderIt(<RepairAnalysisPanel requestId="r1" finished canAsk />, { found: false });
    await userEvent.click(await screen.findByRole("button", { name: "Analyse this repair" }));
    expect(await screen.findByText("Worth a question")).toBeInTheDocument();
    expect(calls).toEqual(["/v1/service-requests/r1/analysis"]);
  });

  it("is not there for a tenant", async () => {
    renderIt(<><RepairAnalysisPanel requestId="r1" finished canAsk={false} /><p>page</p></>, { status: 403 });
    await waitFor(() => expect(screen.getByText("page")).toBeInTheDocument());
    expect(screen.queryByText(/Repair analysis/)).not.toBeInTheDocument();
  });

  it("is on the repair's page for an owner whose home someone else runs", async () => {
    const router = createMemoryRouter([{ path: "/maintenance/:requestId", element: <RequestPage /> }], { initialEntries: ["/maintenance/r1"] });
    renderIt(<RouterProvider router={router} />, { staff: false, roles: ["OWNER"] });
    expect(await screen.findByText("Worth a question")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Analyse again" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve/ })).not.toBeInTheDocument();
  });

  it("shows the latest ones on the home page", async () => {
    renderIt(<MemoryRouter><RecentAnalyses /></MemoryRouter>);
    expect(await screen.findByRole("link", { name: "Leak under the sink" })).toHaveAttribute("href", "/maintenance/r1");
  });
});
