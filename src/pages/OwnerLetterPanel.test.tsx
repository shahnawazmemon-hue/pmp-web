import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { OwnerLetterPanel } from "./OwnerLetterPanel";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("OwnerLetterPanel", () => {
  it("drafts a letter with its facts, and sends the manager's edited text", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
      if (url.endsWith("/v1/reports/owners"))
        return json(200, [{ subject: "owner-1", properties: [{ propertyId: "p1", address: "9 Owner Lane", share: 100 }] }]);
      if (url.endsWith("/v1/organization/members"))
        return json(200, [{ subject: "owner-1", role: "MEMBER", email: "olive@example.com", joinedAt: "2026-01-01T00:00:00Z", invitedBy: null }]);
      if (url.endsWith("/v1/reports/owner-letter"))
        return json(200, { owner: "owner-1", month: "2026-11", title: "November", body: "Hello,\n\nAll let.\n\nKind regards,",
          facts: ["Vacant: 9 Owner Lane"], model: "qwen" });
      if (url.endsWith("/v1/reports/owner-letter/send")) return json(200, { sent: true });
      return json(404, {});
    });
    const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
    const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ApiProvider client={client}>
          <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
            <OwnerLetterPanel currency="USD" />
          </OrgContext.Provider>
        </ApiProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("option", { name: "olive@example.com (1 property)" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Draft the letter" }));
    expect(await screen.findByText("Vacant: 9 Owner Lane")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/owner-letter/send"))).toBe(false);

    const letter = screen.getByLabelText("Letter");
    await userEvent.clear(letter);
    await userEvent.type(letter, "Hello, all let. Kind regards, Pat");
    await userEvent.click(screen.getByRole("button", { name: "Send to olive@example.com" }));
    expect(await screen.findByRole("button", { name: "Sent" })).toBeDisabled();
    await waitFor(() => {
      const sent = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/owner-letter/send"));
      expect(JSON.parse(String(sent?.[1]?.body))).toEqual({
        owner: "owner-1", month: "2026-11", title: "November", body: "Hello, all let. Kind regards, Pat",
      });
    });
  });
});
