import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { NoticesPanel } from "./Notices";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const earlier = {
  id: "n0", propertyId: "p1", sender: "me", title: "Fire alarm test", body: "At 10.", urgent: true, recipients: 12,
  createdAt: "2026-12-10T15:00:00Z",
};

function setUp(canSend = true) {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
    if (url.endsWith("/v1/assistant/draft-message"))
      return json(200, {
        title: "Water off on Tuesday", body: "Hello,\n\nThe water will be off on Tuesday from 9 to [time].\n\nThank you.",
        notes: ["Fill in when the water comes back on"], model: "qwen",
      });
    if (url.endsWith("/v1/properties/p1/notices") && init?.method === "POST") {
      const sent = JSON.parse(String(init.body));
      return json(201, { ...sent, id: "n1", propertyId: "p1", sender: "me", recipients: 12, createdAt: "2026-12-17T15:00:00Z" });
    }
    if (url.endsWith("/v1/properties/p1/notices")) return json(200, [earlier]);
    return json(404, {});
  });
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
          <NoticesPanel target={{ propertyId: "p1" }} canSend={canSend} />
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe("NoticesPanel", () => {
  it("drafts with the assistant, warns about placeholders, and sends only when asked", async () => {
    const fetchMock = setUp();
    expect(await screen.findByText("Fire alarm test")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Message everyone here" }));
    await userEvent.type(await screen.findByLabelText("What to say"), "water off Tuesday 9 to 12");
    await userEvent.click(screen.getByRole("button", { name: "Draft with the assistant" }));
    expect(await screen.findByDisplayValue("Water off on Tuesday")).toBeInTheDocument();
    expect(screen.getByText("Fill in when the water comes back on")).toBeInTheDocument();
    expect(screen.getByText(/still has a \[placeholder\]/)).toBeInTheDocument();
    const asked = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/v1/assistant/draft-message"));
    expect(JSON.parse(String(asked?.[1]?.body))).toEqual({ propertyId: "p1", brief: "water off Tuesday 9 to 12", current: null });
    expect(fetchMock.mock.calls.some(([u, i]) => String(u).endsWith("/notices") && i?.method === "POST")).toBe(false);

    const message = screen.getByLabelText("Message");
    await userEvent.clear(message);
    await userEvent.type(message, "Hello, the water will be off on Tuesday from 9 to 12. Thank you.");
    expect(screen.queryByText(/still has a \[placeholder\]/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send to everyone here" }));

    expect(await screen.findByText("Sent to 12 people.")).toBeInTheDocument();
    await waitFor(() => {
      const posted = fetchMock.mock.calls.find(([u, i]) => String(u).endsWith("/v1/properties/p1/notices") && i?.method === "POST");
      expect(JSON.parse(String(posted?.[1]?.body))).toEqual({
        title: "Water off on Tuesday", body: "Hello, the water will be off on Tuesday from 9 to 12. Thank you.", urgent: false,
      });
    });
    expect(screen.getByText("Water off on Tuesday")).toBeInTheDocument();
  });

  it("shows what was sent without a way to send when not allowed", async () => {
    setUp(false);
    expect(await screen.findByText("Fire alarm test")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Message everyone here" })).not.toBeInTheDocument();
  });
});
