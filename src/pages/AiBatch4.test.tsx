import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { DeadlinesPage } from "./DeadlinesPage";
import { SearchDocumentsPage } from "./SearchDocumentsPage";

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

describe("deadlines", () => {
  it("lists a renewal decision and drafts the notice with what to check", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v1/deadlines/settings")) return json(200, { renewalNoticeDays: 60, depositReturnDays: 30, entryNoticeHours: 24 });
      if (url.includes("/v1/deadlines"))
        return json(200, [
          {
            kind: "RENEWAL_DECISION", due: "2027-01-30", title: "Renew or not: 1 Elm St", leaseId: "l1", action: "DRAFT_RENEWAL",
            detail: "The lease ends 2027-03-31.",
          },
        ]);
      if (url.endsWith("/v1/leases/l1/notice-draft"))
        return json(200, { title: "Your lease renewal", body: "Dear resident…", language: "en", checks: ["Check how it must be delivered."] });
      return json(404, {});
    });
    renderIt(<DeadlinesPage />, fetchMock);
    expect(await screen.findByText("Renew or not: 1 Elm St")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Draft a notice" }));
    await userEvent.click(screen.getByRole("button", { name: "Draft it" }));
    expect(await screen.findByDisplayValue("Your lease renewal")).toBeInTheDocument();
    expect(screen.getByText("Check how it must be delivered.")).toBeInTheDocument();
  });
});

describe("search files", () => {
  it("answers from the files and marks the matching words", async () => {
    const hit = { documentId: "d1", fileName: "roof-warranty.pdf", ownerType: "PROPERTY", ownerId: "p1", snippet: "the «roof» is covered" };
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).endsWith("/v1/assistant/search-documents")
        ? json(200, { answer: "The roof warranty ends in 2031 (source 1).", sources: [hit], hits: [hit] })
        : json(404, {}),
    );
    renderIt(<SearchDocumentsPage />, fetchMock);
    await userEvent.type(screen.getByLabelText("Question"), "when does the roof warranty end");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("The roof warranty ends in 2031 (source 1).")).toBeInTheDocument();
    expect(screen.getByText("roof", { selector: "mark" })).toBeInTheDocument();
  });
});
