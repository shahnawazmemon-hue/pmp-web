import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { WorkOrder } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { MessagesPanel, TimelinePanel, VisitPanel } from "./FollowPanels";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const job = { id: "w1", requestId: "r1", vendorId: "v1", status: "ACCEPTED", offeredAt: "2026-12-17T10:00:00Z" } as WorkOrder;

function renderWith(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>, ui: ReactNode) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
          {ui}
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe("following a repair", () => {
  it("shows the vendor on the way with roughly how long", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(json(200, {
      workOrderId: "w1", status: "ACCEPTED", onTheWayAt: "2026-12-17T10:00:00Z", latitude: 40.005, longitude: -82.99,
      distanceKm: 4.9, etaMinutes: 11, propertyLatitude: 39.96, propertyLongitude: -82.99,
    }));
    renderWith(fetchMock, <VisitPanel job={job} />);
    expect(await screen.findByText("About 11 min away")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See on a map" })).toBeInTheDocument();
  });

  it("says when the drive time is by road", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(json(200, {
      workOrderId: "w1", status: "ACCEPTED", onTheWayAt: "2026-12-17T10:00:00Z", latitude: 40.005, longitude: -82.99,
      distanceKm: 6.2, etaMinutes: 13, etaByRoad: true, propertyLatitude: 39.96, propertyLongitude: -82.99,
    }));
    renderWith(fetchMock, <VisitPanel job={job} />);
    expect(await screen.findByText("13 min by road")).toBeInTheDocument();
  });

  it("lets staff write to the tenant and the vendor", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) =>
      init?.method === "POST"
        ? json(201, { id: "m2", sender: "me", role: "STAFF", body: "Gate code is 1234", createdAt: "2026-12-17T10:05:00Z" })
        : json(200, [{ id: "m1", sender: "t", role: "REPORTER", body: "Side gate is open", createdAt: "2026-12-17T10:00:00Z" }]),
    );
    renderWith(fetchMock, <MessagesPanel job={job} />);
    expect(await screen.findByText("Side gate is open")).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText("Write to the tenant and the vendor"), "Gate code is 1234");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Gate code is 1234")).toBeInTheDocument();
    await waitFor(() => {
      const posted = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
      expect(JSON.parse(String(posted?.[1]?.body))).toEqual({ body: "Gate code is 1234" });
    });
  });

  it("lets a manager have the assistant draft a reply, which they send themselves", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
      if (url.endsWith("/v1/assistant/draft-message"))
        return json(200, { body: "The plumber comes Tuesday at [time].", notes: ["Fill in the time"], model: "qwen" });
      if (init?.method === "POST")
        return json(201, { id: "m2", sender: "me", role: "STAFF", body: "The plumber comes Tuesday at 9.", createdAt: "2026-12-17T10:05:00Z" });
      return json(200, [{ id: "m1", sender: "t", role: "REPORTER", body: "When is someone coming?", createdAt: "2026-12-17T10:00:00Z" }]);
    });
    renderWith(fetchMock, <MessagesPanel job={job} canDraft />);
    await userEvent.click(await screen.findByRole("button", { name: "Draft a reply" }));
    const box = screen.getByPlaceholderText("Write to the tenant and the vendor");
    await waitFor(() => expect(box).toHaveValue("The plumber comes Tuesday at [time]."));
    expect(screen.getByText("Fill in the time")).toBeInTheDocument();
    const asked = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/v1/assistant/draft-message"));
    expect(JSON.parse(String(asked?.[1]?.body))).toEqual({ workOrderId: "w1", brief: null, current: null });
    // Nothing went out until the manager pressed Send
    expect(fetchMock.mock.calls.some(([u, i]) => String(u).endsWith("/messages") && i?.method === "POST")).toBe(false);
    await userEvent.clear(box);
    await userEvent.type(box, "The plumber comes Tuesday at 9.");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("The plumber comes Tuesday at 9.")).toBeInTheDocument();
  });

  it("tells the request's story in order", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(json(200, [
      { at: "2026-12-17T09:00:00Z", kind: "REPORTED", text: "Reported: Dripping tap" },
      { at: "2026-12-17T09:30:00Z", kind: "ACCEPTED", text: "Buckeye Plumbing took the job" },
    ]));
    renderWith(fetchMock, <TimelinePanel requestId="r1" />);
    const items = await screen.findAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Reported: Dripping tap");
    expect(items[1]).toHaveTextContent("Buckeye Plumbing took the job");
  });
});
