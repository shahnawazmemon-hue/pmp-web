import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { ServiceRequest } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { ApprovalPanel } from "./ApprovalPanel";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const pending: ServiceRequest = {
  id: "r1", propertyId: "p1", unitId: null, leaseId: "l1", category: "GENERAL", urgency: "ROUTINE",
  title: "Sink leaking", description: "Water under the sink", status: "OPEN", reportedBy: "tenant1",
  createdAt: "2026-12-16T10:00:00Z", dispatchDueAt: "2026-12-17T10:00:00Z", escalated: false, approval: "PENDING",
};

const reading = {
  requestId: "r1", status: "DONE", trade: "PLUMBING", urgency: "URGENT", safety: [],
  costLow: { amount: 120, currency: "USD" }, costHigh: { amount: 180, currency: "USD" },
  mediaCount: 2, requestedAt: "2026-12-16T10:00:00Z",
};

function renderPanel(request: ServiceRequest, fetchMock: ReturnType<typeof vi.fn<typeof fetch>>, canDecide = true) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider
          value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: canDecide }}
        >
          <ApprovalPanel request={request} canDecide={canDecide} />
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

function bodyOf(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>, path: string) {
  const call = fetchMock.mock.calls.find(([input, init]) => init?.method === "POST" && String(input).endsWith(path));
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
}

describe("ApprovalPanel", () => {
  it("approves with the assistant's trade and urgency and a spending cap", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      if (init?.method === "POST") return json(200, { ...pending, approval: "APPROVED", status: "ASSIGNED" });
      return String(input).endsWith("/assessment") ? json(200, reading) : json(404, { status: 404 });
    });
    renderPanel(pending, fetchMock);
    expect(await screen.findByText(/\$120\.00 – \$180\.00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Assistant suggests Plumbing" }));
    await userEvent.click(screen.getByRole("button", { name: "Assistant suggests Urgent" }));
    await userEvent.type(screen.getByLabelText("Spend up to (optional, USD)"), "200");
    await userEvent.click(screen.getByRole("button", { name: "Approve and find a provider" }));
    await waitFor(() =>
      expect(bodyOf(fetchMock, "/v1/service-requests/r1/approve")).toEqual({
        category: "PLUMBING", urgency: "URGENT", costLimit: "200", currency: "USD",
      }),
    );
  });

  it("turns a request down only with a reason", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) =>
      init?.method === "POST" ? json(200, { ...pending, approval: "REJECTED", status: "CANCELLED" }) : json(404, { status: 404 }),
    );
    renderPanel(pending, fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Turn down" }));
    const submit = screen.getByRole("button", { name: "Turn down the request" });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Why? The tenant sees this."), "Covered by the tenant under the lease");
    await userEvent.click(submit);
    await waitFor(() =>
      expect(bodyOf(fetchMock, "/v1/service-requests/r1/reject")).toEqual({ reason: "Covered by the tenant under the lease" }),
    );
  });

  it("tells staff who cannot decide that it is waiting", () => {
    renderPanel(pending, vi.fn<typeof fetch>().mockResolvedValue(json(404, { status: 404 })), false);
    expect(screen.getByRole("heading", { name: "Waiting for approval" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve/ })).not.toBeInTheDocument();
  });

  it("shows why a request was turned down", () => {
    renderPanel(
      { ...pending, approval: "REJECTED", status: "CANCELLED", decidedBy: "landlord1", decidedAt: "2026-12-16T11:00:00Z", decisionNote: "Tenant's own appliance" },
      vi.fn<typeof fetch>(),
    );
    expect(screen.getByRole("heading", { name: "Turned down" })).toBeInTheDocument();
    expect(screen.getByText("Tenant's own appliance")).toBeInTheDocument();
  });
});
