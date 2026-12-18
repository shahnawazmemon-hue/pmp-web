import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { FillFromLease } from "./FillFromLease";
import type { LeaseDraft } from "../api/assistant";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const draft: LeaseDraft = {
  startDate: "2027-01-01", endDate: "2027-12-31", monthlyRent: { amount: 2150, currency: "USD" }, dueDay: 1,
  tenants: [{ name: "Ana Ruiz", email: "ana@example.com", role: "PRIMARY" }],
  terms: ["No smoking", "One cat allowed"], notes: ["Page 3 is missing"], model: "qwen",
};

const doc = { id: "d1", ownerType: "PROPERTY", ownerId: "p1", kind: "LEASE_AGREEMENT", fileName: "lease.pdf", contentType: "application/pdf" };

function setUp(enabled = true) {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith("/v1/assistant")) return json(200, { enabled });
    if (url.endsWith("/v1/documents/uploads")) return json(201, { documentId: "d1", uploadUrl: "https://store/put", headers: {} });
    if (url === "https://store/put") return new Response(null, { status: 200 });
    if (url.endsWith("/v1/documents/d1/complete")) return json(200, { ...doc, status: "PROCESSING" });
    if (url.includes("/v1/documents?")) return json(200, [{ ...doc, status: "AVAILABLE" }]);
    if (url.endsWith("/v1/assistant/read-lease") && init?.method === "POST") return json(200, draft);
    return json(404, { status: 404 });
  });
  const onDraft = vi.fn();
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
          <FillFromLease propertyId="p1" onDraft={onDraft} wait={1} />
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return { fetchMock, onDraft };
}

afterEach(() => vi.unstubAllGlobals());

describe("FillFromLease", () => {
  it("uploads the lease to the property, waits for the scan, and fills the form", async () => {
    const { fetchMock, onDraft } = setUp();
    const file = new File(["%PDF-1.7"], "lease.pdf", { type: "application/pdf" });
    await userEvent.upload(await screen.findByLabelText("Signed lease file"), file);

    await waitFor(() => expect(onDraft).toHaveBeenCalledWith(draft, file));
    expect(await screen.findByRole("status")).toHaveTextContent("Filled from lease.pdf");
    expect(screen.getByText("Page 3 is missing")).toBeInTheDocument();
    expect(screen.getByText(/No smoking · One cat allowed/)).toBeInTheDocument();

    const start = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/v1/documents/uploads"));
    expect(JSON.parse(String(start?.[1]?.body))).toMatchObject({ ownerType: "PROPERTY", ownerId: "p1", kind: "LEASE_AGREEMENT" });
    const read = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/v1/assistant/read-lease"));
    expect(JSON.parse(String(read?.[1]?.body))).toEqual({ documentId: "d1" });
  });

  it("is not offered without an assistant", async () => {
    const { fetchMock } = setUp(false);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Fill from a signed lease" })).not.toBeInTheDocument();
  });
});
