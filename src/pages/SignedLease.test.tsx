import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { SignedLeasePanel } from "./SignedLease";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const doc = (id: string, name: string, by: string, at: string) => ({
  id, ownerType: "LEASE", ownerId: "l1", kind: "LEASE_AGREEMENT", fileName: name, contentType: "application/pdf",
  sizeBytes: 1000, status: "AVAILABLE", uploadedBy: by, createdAt: at, availableAt: at,
});

describe("SignedLeasePanel", () => {
  it("shows the manager's copies, newest in use, and not the tenant's upload", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v1/documents?")) {
        return json(200, [
          doc("d1", "lease-v1.pdf", "manager", "2027-01-01T10:00:00Z"),
          doc("d2", "lease-v2.pdf", "manager", "2027-01-02T10:00:00Z"),
          doc("d3", "my-lease.pdf", "tenant-1", "2027-01-03T10:00:00Z"),
        ]);
      }
      if (url.includes("/download")) return json(200, { url: "https://files/x", expiresAt: "2027-01-03T10:05:00Z" });
      return json(404, {});
    });
    const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
    const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ApiProvider client={client}>
          <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
            <SignedLeasePanel leaseId="l1" parties={[{ subject: "tenant-1", email: "t@example.com", role: "PRIMARY" }]} canManage />
          </OrgContext.Provider>
        </ApiProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("link", { name: "lease-v2.pdf" })).toHaveAttribute("href", "https://files/x");
    expect(screen.getByText(/the one in use/).parentElement).toHaveTextContent("lease-v2.pdf");
    expect(screen.getByText("lease-v1.pdf", { exact: false })).toBeInTheDocument();
    expect(screen.queryByText("my-lease.pdf")).not.toBeInTheDocument();
    expect(screen.getByText("Upload a new copy")).toBeInTheDocument();
  });
});
