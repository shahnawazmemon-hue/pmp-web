import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { WorkOrder } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { JobCheckPanel } from "./JobCheckPanel";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const done = { id: "w1", requestId: "r1", vendorId: "v1", status: "COMPLETED", offeredAt: "2026-12-17T10:00:00Z" } as WorkOrder;
const check = {
  workOrderId: "w1",
  cost: {
    verdict: "ABOVE_QUOTE", invoice: { amount: 420, currency: "USD" }, quote: { amount: 350, currency: "USD" },
    overBy: { amount: 70, currency: "USD" }, note: "Above the quote the job was given at.",
  },
  work: {
    verdict: "NOT_SHOWN", findings: ["The after photo shows a different cupboard"],
    ask: "Could you send a photo of the pipe under the sink now?", beforePhotos: 1, afterPhotos: 1, model: "qwen",
  },
  checkedAt: "2026-12-17T12:00:00Z",
};

function setUp(job: WorkOrder) {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
    if (url.endsWith("/v1/assistant/check-job/w1")) return json(200, check);
    if (url.endsWith("/v1/work-orders/w1/messages") && init?.method === "POST")
      return json(201, { id: "m1", sender: "me", role: "STAFF", body: check.work.ask, createdAt: "2026-12-17T12:01:00Z" });
    return json(404, {});
  });
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
          <JobCheckPanel job={job} />
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe("JobCheckPanel", () => {
  it("shows the price and photo checks, and sends the question only when asked", async () => {
    const fetchMock = setUp(done);
    await userEvent.click(await screen.findByRole("button", { name: "Check price and photos" }));
    expect(await screen.findByText("Above the quote")).toBeInTheDocument();
    expect(screen.getByText("Photos don't show the fix")).toBeInTheDocument();
    expect(screen.getByText("The after photo shows a different cupboard")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u, i]) => String(u).endsWith("/messages") && i?.method === "POST")).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Send in the job chat" }));
    expect(await screen.findByRole("button", { name: "Sent in the chat" })).toBeDisabled();
    await waitFor(() => {
      const sent = fetchMock.mock.calls.find(([u, i]) => String(u).endsWith("/messages") && i?.method === "POST");
      expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ body: "Could you send a photo of the pipe under the sink now?" });
    });
  });

  it("is not offered before the job is finished", async () => {
    const fetchMock = setUp({ ...done, status: "IN_PROGRESS" } as WorkOrder);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Check price and photos" })).not.toBeInTheDocument();
  });
});
