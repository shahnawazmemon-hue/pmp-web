import { describe, expect, it, vi, type Mock } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { WorkOrder } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { JobRating } from "./RequestExtras";

const done: WorkOrder = {
  id: "w1",
  requestId: "r1",
  vendorId: "v1",
  status: "COMPLETED",
  quote: null,
  invoice: { amount: 80, currency: "USD" },
  notes: "New washer",
  offeredAt: "2027-03-01T17:00:00Z",
  acceptedAt: "2027-03-01T17:02:00Z",
  checkedInAt: "2027-03-01T17:40:00Z",
  completedAt: "2027-03-01T18:10:00Z",
  autoOffered: false,
  answerBy: null,
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function renderRating(fetchMock: Mock<typeof fetch>, canRate = true) {
  const api = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={api}>
        <OrgContext.Provider
          value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}
        >
          <JobRating order={done} canRate={canRate} />
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe("JobRating", () => {
  it("shows the rating a job has", async () => {
    renderRating(vi.fn<typeof fetch>().mockImplementation(async () => json(200, {
      workOrderId: "w1", vendorId: "v1", stars: 4, comment: "Quick and tidy", ratedBy: "t", ratedAt: "2027-03-02T09:00:00Z",
    })));
    expect(await screen.findByLabelText("4 of 5 stars")).toBeInTheDocument();
    expect(screen.getByText("“Quick and tidy”")).toBeInTheDocument();
  });

  it("lets a manager rate a job nobody rated", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json(404, { status: 404, detail: "Not found" }))
      .mockResolvedValueOnce(json(201, {
        workOrderId: "w1", vendorId: "v1", stars: 5, comment: null, ratedBy: "m", ratedAt: "2027-03-02T09:00:00Z",
      }))
      .mockImplementation(async () => json(200, {
        workOrderId: "w1", vendorId: "v1", stars: 5, comment: null, ratedBy: "m", ratedAt: "2027-03-02T09:00:00Z",
      }));
    renderRating(fetchMock);
    const rate = await screen.findByRole("button", { name: "Rate" });
    expect(rate).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "5 stars" }));
    await userEvent.click(rate);
    expect(await screen.findByLabelText("5 of 5 stars")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe("/v1/work-orders/w1/rating");
    expect(JSON.parse(init.body as string)).toEqual({ stars: 5 });
  });

  it("says so when staff who cannot rate see an unrated job", async () => {
    renderRating(vi.fn<typeof fetch>().mockImplementation(async () => json(404, { status: 404 })), false);
    expect(await screen.findByText("Not rated yet")).toBeInTheDocument();
  });
});
