import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { WarningsPanel } from "./WarningsPanel";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("WarningsPanel", () => {
  it("lists the warnings with links, and explains a repeat repair on request", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
      if (url.endsWith("/v1/reports/warnings")) {
        return json(200, [
          { kind: "RENEWAL", severity: "HIGH", title: "Lease at 9 Warning Way ends in 20 days", detail: "No renewal drafted",
            link: "/leases/l1", requestIds: [] },
          { kind: "REPEAT_REPAIR", severity: "MEDIUM", title: "2 plumbing repairs at 9 Warning Way", detail: "Sink leaking; again",
            link: "/maintenance/r2", requestIds: ["r1", "r2"] },
        ]);
      }
      if (url.endsWith("/v1/reports/warnings/explain")) return json(200, { sameProblem: true, note: "Replace the trap.", model: "qwen" });
      return json(404, {});
    });
    const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
    const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ApiProvider client={client}>
            <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
              <WarningsPanel />
            </OrgContext.Provider>
          </ApiProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("link", { name: "Lease at 9 Warning Way ends in 20 days" })).toHaveAttribute("href", "/leases/l1");
    await userEvent.click(await screen.findByRole("button", { name: "What might be behind it?" }));
    expect(await screen.findByText(/Looks like the same problem. Replace the trap./)).toBeInTheDocument();
    await waitFor(() => {
      const sent = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/warnings/explain"));
      expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ requestIds: ["r1", "r2"] });
    });
  });
});
