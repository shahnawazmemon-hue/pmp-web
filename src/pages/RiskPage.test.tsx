import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { RiskPage } from "./RiskPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const flag = {
  id: "f1", subjectType: "BILL", subjectId: "w1", title: "Bill from Rivera Plumbing: Leaking tap", score: 70, level: "HIGH",
  reasons: [
    { code: "bill.same-invoice-file", text: "The same invoice file was already sent for another job on Nov 3.", weight: 50, at: "2026-12-19T10:00:00Z" },
    { code: "bill.no-check-in", text: "The job was marked done without checking in at the property.", weight: 20, at: "2026-12-19T10:00:00Z" },
  ],
  status: "OPEN", createdAt: "2026-12-19T10:00:00Z", updatedAt: "2026-12-19T10:00:00Z",
};

function renderPage(fetchMock: typeof fetch, canManage: boolean) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage }}>
          <MemoryRouter>
            <RiskPage />
          </MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe("RiskPage", () => {
  it("shows what looks wrong and lets a manager clear it with a note", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "POST" && url.endsWith("/v1/risk/flags/f1/review")) return json(200, { ...flag, status: "CLEARED" });
      if (url.includes("/v1/risk/flags")) return json(200, [flag]);
      return json(404, { status: 404 });
    });
    renderPage(fetchMock, true);
    expect(await screen.findByText("Bill from Rivera Plumbing: Leaking tap")).toBeInTheDocument();
    expect(screen.getByText(/High risk · 70/)).toBeInTheDocument();
    expect(screen.getByText("The job was marked done without checking in at the property.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Note"), "Vendor resent by mistake");
    await userEvent.click(screen.getByRole("button", { name: "Not fraud" }));
    const post = fetchMock.mock.calls.find(([, i]) => i?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ decision: "CLEAR", note: "Vendor resent by mistake" });
  });

  it("only shows staff what was found, without the decisions", async () => {
    renderPage(vi.fn<typeof fetch>().mockResolvedValue(json(200, [flag])), false);
    expect(await screen.findByText("Bill from Rivera Plumbing: Leaking tap")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm fraud" })).not.toBeInTheDocument();
  });
});
