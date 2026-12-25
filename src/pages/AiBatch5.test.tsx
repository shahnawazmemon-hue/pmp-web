import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { SortedInbox } from "./SortedInbox";
import { MakeReadyPanel } from "./MakeReadyPanel";
import { RepeatRepairsPage } from "./RepeatRepairsPage";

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

const note = (id: string, title: string, link: string | null) => ({
  id, messageClass: "TRANSACTIONAL", title, body: null, link, sendAt: "2026-12-25T10:00:00Z", readAt: null,
});

describe("sorted inbox", () => {
  it("puts emergencies first and offers the drafted reply", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).endsWith("/v1/inbox/triage")
        ? json(200, [
            { notification: note("n1", "Water coming through the ceiling", "/maintenance/r1"), urgency: "NOW", topic: "REPAIR" },
            {
              notification: note("n2", "Can I paint the bedroom?", "/leases/l1"), urgency: "THIS_WEEK", topic: "QUESTION",
              draft: "Thanks for asking; let me check and get back to you.", replyTo: "LEASE:l1",
            },
          ])
        : json(404, {}),
    );
    renderIt(<SortedInbox />, fetchMock);
    expect(await screen.findByText("Needs you now")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reply to the tenants" }));
    expect(screen.getByLabelText("Reply")).toHaveValue("Thanks for asking; let me check and get back to you.");
  });
});

describe("make-ready", () => {
  it("plans the turnover and creates the repairs kept", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/make-ready"))
        return json(200, {
          leaseId: "l1", daysVacant: 4, currency: "USD", notes: [], fromInspection: true,
          jobs: [
            { step: 1, trade: "PAINTING", title: "Patch and paint the living room", days: 3, costLow: 300, costHigh: 600 },
            { step: 2, trade: "CLEANING", title: "Deep clean", days: 1 },
          ],
        });
      if (url.endsWith("/make-ready/repairs")) return json(200, { requestIds: ["r1", "r2"] });
      return json(404, {});
    });
    renderIt(<MakeReadyPanel leaseId="l1" />, fetchMock);
    await userEvent.click(screen.getByRole("button", { name: "Plan the turnover" }));
    expect(await screen.findByText(/4 working days/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Create 2 repairs" }));
    expect(await screen.findByRole("button", { name: "2 repairs created" })).toBeInTheDocument();
  });
});

describe("repeat repairs", () => {
  it("shows what keeps coming back and the advice", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).includes("/v1/insights/repeat-repairs")
        ? json(200, [
            {
              propertyId: "p1", place: "12 Elm St, 2B", category: "PLUMBING", problem: "Kitchen sink trap leaks", count: 3,
              spent: 1400, currency: "USD", advice: "Replace the trap and supply lines.", replaceLow: 250, replaceHigh: 400,
              repairs: [{ id: "r1", title: "Leak under the sink", reportedAt: "2026-03-01T10:00:00Z", billed: 310 }],
            },
          ])
        : json(404, {}),
    );
    renderIt(<RepeatRepairsPage />, fetchMock);
    expect(await screen.findByText("Replace the trap and supply lines.")).toBeInTheDocument();
    expect(screen.getByText(/3 plumbing repairs in a year/)).toBeInTheDocument();
  });
});
