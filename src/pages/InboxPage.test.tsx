import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { consolePath } from "../api/inbox";
import { OrgContext } from "../org/OrgProvider";
import { InboxPage } from "./InboxPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const messages = [
  { id: "n1", messageClass: "EMERGENCY", title: "Emergency: Burst pipe", body: null, link: "/service-requests/r1",
    sendAt: "2027-03-02T09:00:00Z", readAt: null },
  { id: "n2", messageClass: "TRANSACTIONAL", title: "Your lease is signed", body: "Welcome home", link: "/leases/l1",
    sendAt: "2027-03-01T09:00:00Z", readAt: "2027-03-01T10:00:00Z" },
];

function renderInbox() {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const path = new URL(String(input), "http://x").pathname;
    if (init?.method === "POST") return path.endsWith("/read") && !path.includes("/n") ? json(200, { unread: 0 }) : new Response(null, { status: 204 });
    if (path === "/v1/me/notifications/unread") return json(200, { unread: 1 });
    if (path === "/v1/me/notifications") return json(200, messages);
    return json(404, { status: 404 });
  });
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider
          value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}
        >
          <MemoryRouter initialEntries={["/inbox"]}>
            <Routes>
              <Route path="/inbox" element={<InboxPage />} />
              <Route path="/service-requests/:id" element={<p>Request page</p>} />
            </Routes>
          </MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe("consolePath", () => {
  it("leads leases and requests to their pages, and jobs nowhere", () => {
    expect(consolePath("/leases/l1")).toBe("/leases/l1");
    expect(consolePath("/leases/l1/balance")).toBe("/leases/l1/balance");
    expect(consolePath("/service-requests/r1")).toBe("/service-requests/r1");
    expect(consolePath("/work-orders/w1")).toBeNull();
    expect(consolePath(null)).toBeNull();
  });
});

describe("InboxPage", () => {
  it("lists messages, opens one where it leads and marks it read", async () => {
    const fetchMock = renderInbox();
    expect(await screen.findByText("1 unread")).toBeInTheDocument();
    expect(screen.getByText("Welcome home")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Emergency: Burst pipe" }));
    expect(await screen.findByText("Request page")).toBeInTheDocument();
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([input, init]) => init?.method === "POST" && String(input).includes("/v1/me/notifications/n1/read"))).toBe(true),
    );
  });

  it("marks everything read", async () => {
    const fetchMock = renderInbox();
    await userEvent.click(await screen.findByRole("button", { name: "Mark all read" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([input, init]) => init?.method === "POST" && String(input).endsWith("/v1/me/notifications/read"))).toBe(true),
    );
  });
});
