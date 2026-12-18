import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { Bill, Role } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { BillRow } from "./BillsPage";

const bill: Bill = {
  id: "b1",
  vendorId: "v1",
  vendorName: "Loop Plumbing",
  propertyId: "p1",
  requestId: "r1",
  amount: { amount: 325, currency: "USD" },
  invoicedOn: "2027-03-01",
  dueDate: "2027-03-31",
  status: "PENDING_APPROVAL",
  approvedBy: null,
  approvedAt: null,
  rejectedBy: null,
  rejectionReason: null,
  payoutId: null,
  paymentMethod: null,
  paymentReference: null,
  paidOn: null,
  paidBy: null,
  createdAt: "2027-03-01T17:00:00Z",
};

function renderRow(role: Role, fetchMock = vi.fn()) {
  const api = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ApiProvider client={api}>
        <OrgContext.Provider
          value={{
            org: membership,
            memberships: [membership],
            switchTo: () => {},
            isStaff: role !== "MEMBER",
            canManage: role === "ADMIN" || role === "MANAGER",
          }}
        >
          <MemoryRouter>
            <table>
              <tbody>
                <BillRow bill={bill} />
              </tbody>
            </table>
          </MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe("a bill awaiting approval", () => {
  it("is approved by a manager in one click", async () => {
    const fetchMock = renderRow(
      "MANAGER",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ...bill, status: "APPROVED" }), { headers: { "content-type": "application/json" } }),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(fetchMock).toHaveBeenCalledWith("/v1/bills/b1/approve", expect.objectContaining({ method: "POST" }));
  });

  it("needs a reason to be rejected", async () => {
    const fetchMock = renderRow(
      "MANAGER",
      vi.fn().mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } })),
    );
    await userEvent.click(screen.getByRole("button", { name: "Reject" }));
    const submit = screen.getByRole("button", { name: "Reject bill" });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Why the bill is rejected"), "Duplicate invoice");
    await userEvent.click(submit);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/v1/bills/b1/reject");
    expect(JSON.parse(init.body as string)).toEqual({ reason: "Duplicate invoice" });
  });

  it("is set against similar bills on request, without approving it", async () => {
    const fetchMock = renderRow(
      "MANAGER",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({
          billId: "b1", verdict: "WELL_ABOVE", peers: 6, median: 180,
          note: "Well above what similar plumbing jobs here were billed 150.00 to 210.00 USD (median 180.00, 6 jobs).",
          similar: [{ title: "Leaking trap", amount: 160, invoicedOn: "2027-01-10", sameProperty: true }],
          comment: "The earlier jobs were small reseals; this one replaced the trap.", ask: "Could you list the parts used?",
        }), { headers: { "content-type": "application/json" } }),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Check the price" }));
    expect(await screen.findByText("Well above the usual")).toBeInTheDocument();
    expect(screen.getByText(/this one replaced the trap/)).toBeInTheDocument();
    expect(screen.getByText(/Could you list the parts used/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/v1/bills/b1/price-check", expect.objectContaining({ method: "POST" }));
    expect(fetchMock).not.toHaveBeenCalledWith("/v1/bills/b1/approve", expect.anything());
  });

  it("shows staff no buttons", () => {
    renderRow("STAFF");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Pending approval")).toBeInTheDocument();
  });
});
