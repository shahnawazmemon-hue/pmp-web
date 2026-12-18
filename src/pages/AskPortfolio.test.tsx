import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { AskPortfolio } from "./AskPortfolio";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const answer = {
  question: "Which units are vacant?", source: "RENT_ROLL", period: "as of 2026-12-17",
  answer: "One unit is vacant: 8 Question Court.", figures: [{ label: "Vacant units", value: "1" }],
  table: { title: "Rent roll", subtitle: ["As of 2026-12-17"], headers: ["Property", "Unit", "Status"], numeric: [false, false, false],
    rows: [["8 Question Court, Chicago", "Main", "VACANT"]], totals: [] },
  rowsInReport: 1, model: "qwen",
};

describe("AskPortfolio", () => {
  it("answers a question with the rows it rests on", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
      if (url.endsWith("/v1/reports/ask")) return json(200, answer);
      return json(404, {});
    });
    const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
    const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ApiProvider client={client}>
            <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
              <AskPortfolio />
            </OrgContext.Provider>
          </ApiProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Which units are vacant?" }));
    expect(await screen.findByText("One unit is vacant: 8 Question Court.")).toBeInTheDocument();
    expect(screen.getByText("Vacant units")).toBeInTheDocument();
    await waitFor(() => {
      const sent = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/v1/reports/ask"));
      expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ question: "Which units are vacant?" });
    });
    await userEvent.click(screen.getByRole("button", { name: "Show the rows (1)" }));
    expect(screen.getByText("VACANT")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the report" })).toHaveAttribute("href", "/reports");
  });
});
