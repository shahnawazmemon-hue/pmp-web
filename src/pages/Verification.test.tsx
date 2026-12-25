import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { VerificationPage } from "./VerificationPage";
import { VerificationReviewPage } from "./VerificationReviewPage";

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

describe("verification", () => {
  it("shows the badges and verifies the manager's identity", async () => {
    let verified = false;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/me/identity") && init?.method === "POST") {
        verified = true;
        return json(200, { status: "VERIFIED" });
      }
      if (url.endsWith("/v1/me/identity"))
        return json(200, verified ? { status: "VERIFIED", verifiedName: "Ana Ruiz", test: true } : { status: "NONE", test: false });
      if (url.endsWith("/v1/verification"))
        return json(200, { badges: { identity: false, ownedProperties: ["p1"], licenses: [] }, checks: [] });
      if (url.includes("/v1/properties")) return json(200, []);
      return json(404, {});
    });
    renderIt(<VerificationPage />, fetchMock);
    expect(await screen.findByText(/Owner of 1 home/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Your name as on your ID"), "Ana Ruiz");
    await userEvent.click(screen.getByRole("button", { name: "Verify my identity" }));
    expect(await screen.findByText("Ana Ruiz")).toBeInTheDocument();
    expect(screen.getByText(/nothing was checked/)).toBeInTheDocument();
  });

  it("lets a reviewer see the reasons and needs a note to reject", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).endsWith("/v1/verification/review")
        ? json(200, [
            {
              organization: "Ruiz Homes", verifiedNames: ["Ana Ruiz"],
              check: {
                id: "c1", orgId: "o1", kind: "OWNERSHIP", address: "12 Elm St, Springfield", suggestion: "MATCH", status: "SUBMITTED",
                createdAt: "2026-12-20T10:00:00Z",
                findings: { kind: "PROPERTY_TAX_BILL", owners: ["RUIZ ANA"], reasons: ["The property's address is on the document."] },
              },
            },
          ])
        : json(404, {}),
    );
    renderIt(<VerificationReviewPage />, fetchMock);
    expect(await screen.findByText("The property's address is on the document.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject" })).toBeDisabled();
    expect(screen.getByText("Suggests match")).toBeInTheDocument();
  });
});
