import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { ExplainBill } from "./ExplainBill";
import { LeaseReviewPanel } from "./LeaseReviewPanel";
import { PhotoCoach } from "./PhotoCoach";
import { WelcomeGuidePanel } from "./WelcomeGuide";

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

describe("bill explained", () => {
  it("answers in words, with the sums behind it", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      json(200, {
        month: "2026-12", previousMonth: "2026-11", currency: "USD", total: 1600, previousTotal: 1500, change: 100, stillOwed: 1600,
        reasons: ["A late fee of $50.00 was added."], answer: "Your bill went up because of a late fee.", askManager: false, model: "m",
      }),
    );
    renderIt(<ExplainBill leaseId="l1" />, fetchMock);
    await userEvent.type(screen.getByLabelText("Question about the bill"), "Why more?");
    await userEvent.click(screen.getByRole("button", { name: "Explain the bill" }));
    expect(await screen.findByText("Your bill went up because of a late fee.")).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ leaseId: "l1", question: "Why more?" });
  });
});

describe("welcome guide", () => {
  it("drafts, shows what's missing, and publishes what the manager checked", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/welcome-guide/draft"))
        return json(200, { sections: [{ heading: "Hot water", text: "A Rheem XE50." }], missing: ["Trash day"], rulesUsed: false });
      if (init?.method === "PUT") {
        const b = JSON.parse(String(init.body));
        return json(200, { id: "g1", propertyId: "p1", sections: b.sections, published: b.publish, updatedAt: "2026-12-25T10:00:00Z" });
      }
      return new Response(null, { status: 204 });
    });
    renderIt(<WelcomeGuidePanel propertyId="p1" units={[]} />, fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Draft a guide" }));
    expect(await screen.findByText("Trash day")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Text 1"), " In the closet.");
    await userEvent.click(screen.getByRole("button", { name: "Publish to tenants" }));
    expect(await screen.findByText("Published.")).toBeInTheDocument();
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({
      sections: [{ heading: "Hot water", text: "A Rheem XE50. In the closet." }], publish: true,
    });
  });
});

describe("lease review", () => {
  it("shows what to look at first", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
      if (url.includes("/v1/documents")) return json(200, [{ id: "d1", kind: "LEASE_AGREEMENT", status: "AVAILABLE", fileName: "old-lease.pdf" }]);
      if (url.endsWith("/v1/assistant/review-lease"))
        return json(200, {
          comparedWithTemplate: false, toLookAt: 1, notes: ["It isn't legal advice."],
          findings: [
            { topic: "LATE_FEES", label: "Late fees", verdict: "MISSING", note: "Nothing about late rent" },
            { topic: "PETS", label: "Pets", verdict: "OK", quote: "One cat allowed" },
          ],
        });
      return json(404, {});
    });
    renderIt(<LeaseReviewPanel propertyId="p1" />, fetchMock);
    await userEvent.selectOptions(await screen.findByLabelText("Lease to review"), "d1");
    await userEvent.click(screen.getByRole("button", { name: "Review it" }));
    expect(await screen.findByText("Nothing about late rent")).toBeInTheDocument();
    expect(screen.getByText("Missing")).toBeInTheDocument();
  });
});

describe("photo coaching", () => {
  it("names the photo to fix, the missing rooms, and hands over the order", async () => {
    const onOrder = vi.fn();
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      json(200, {
        photos: [
          { documentId: "a", room: "bathroom", issues: ["Dark: open the blinds and turn the lights on"], tip: "Shoot in daylight", quality: 2 },
          { documentId: "b", room: "living room", issues: [], quality: 5 },
        ],
        missing: ["kitchen"], order: ["b", "a"], leftOut: 0,
      }),
    );
    renderIt(<PhotoCoach propertyId="p1" names={new Map([["a", "bath.jpg"]])} blocked={false} onOrder={onOrder} />, fetchMock);
    await userEvent.click(screen.getByRole("button", { name: "Coach me on these photos" }));
    expect(await screen.findByText("bath.jpg")).toBeInTheDocument();
    expect(screen.getByText(/kitchen/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Use the suggested order" }));
    expect(onOrder).toHaveBeenCalledWith(["b", "a"]);
  });
});
