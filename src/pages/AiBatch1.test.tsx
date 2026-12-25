import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { AskAboutHome } from "./AskAboutHome";
import { DepositPanel } from "./DepositPanel";
import { WordingCheckButton } from "../components/WordingCheck";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function renderIt(ui: React.ReactNode, fetchMock: typeof fetch, role: "MANAGER" | "TENANT" = "MANAGER") {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: role as "MANAGER" };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider
          value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: role === "MANAGER", canManage: role === "MANAGER" }}
        >
          <MemoryRouter>{ui}</MemoryRouter>
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

const call = (m: ReturnType<typeof vi.fn<typeof fetch>>, path: string) =>
  m.mock.calls.find(([i, init]) => init?.method === "POST" && String(i).includes(path));

afterEach(() => vi.unstubAllGlobals());

describe("fair housing check", () => {
  it("shows what could break fair housing rules, with neutral words", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      json(200, {
        findings: [{ quote: "No kids", why: "Turns away families with children.", suggestion: "Describe the home.", source: "RULE" }],
        assistantChecked: true,
      }),
    );
    renderIt(<WordingCheckButton text="Quiet flat. No kids." kind="LISTING" />, fetchMock);
    await userEvent.click(screen.getByRole("button", { name: "Check fair housing wording" }));
    expect(await screen.findByText(/Turns away families with children/)).toBeInTheDocument();
    expect(JSON.parse(String(call(fetchMock, "/v1/assistant/check-wording")?.[1]?.body))).toEqual({ text: "Quiet flat. No kids.", kind: "LISTING" });
  });
});

describe("AskAboutHome", () => {
  it("answers, offers the repair it filled in, and hands a question to the manager", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant/ask-lease"))
        return json(200, {
          answer: "That sounds like a leak. Turn off the valve under the sink.",
          quotes: [],
          fromLease: false,
          leaseAttached: true,
          suggest: "REPORT_REPAIR",
          repair: { title: "Leaking kitchen sink", description: "Water under the sink.", trade: "PLUMBING", urgency: "URGENT" },
        });
      if (url.endsWith("/v1/service-requests")) return json(201, { id: "r1" });
      if (url.endsWith("/hand-off")) return json(200, { managersTold: 1 });
      return json(404, {});
    });
    renderIt(<AskAboutHome leaseId="l1" propertyId="p1" />, fetchMock, "TENANT");
    await userEvent.type(screen.getByLabelText("Your question"), "The sink is leaking");
    await userEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText(/Turn off the valve/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send repair request" }));
    expect(await screen.findByText(/Repair request sent/)).toBeInTheDocument();
    expect(JSON.parse(String(call(fetchMock, "/v1/service-requests")?.[1]?.body))).toMatchObject({
      propertyId: "p1", leaseId: "l1", category: "PLUMBING", urgency: "URGENT", title: "Leaking kitchen sink",
    });
    await userEvent.click(screen.getByRole("button", { name: "Ask my manager instead" }));
    expect(await screen.findByText(/Sent to your manager/)).toBeInTheDocument();
  });
});

describe("DepositPanel", () => {
  it("fills lines from the suggestion; nothing is issued until the manager puts the costs and previews", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
      if (url.includes("/deposit-statement") && url.includes("preview=true"))
        return json(200, {
          leaseId: "l1", depositHeld: { amount: 500, currency: "USD" }, deductions: { amount: 350, currency: "USD" },
          credits: { amount: 0, currency: "USD" }, owedBefore: { amount: 0, currency: "USD" }, applied: { amount: 350, currency: "USD" },
          refund: { amount: 150, currency: "USD" }, balanceDue: { amount: 0, currency: "USD" }, lines: [], preview: true,
        });
      if (url.includes("/deposit-statement")) return json(404, { status: 404 });
      if (url.endsWith("/v1/assistant/suggest-deposit/l1"))
        return json(200, {
          leaseId: "l1", currency: "USD", depositHeld: 500, comparedRooms: 2,
          lines: [
            { kind: "DAMAGE", description: "Kitchen: burn mark on the counter", room: "Kitchen", photos: [], note: "Put the cost." },
            { kind: "DAMAGE", description: "Repair: Broken bedroom door", amount: 250, requestId: "r1", photos: [] },
          ],
          wear: [{ room: "Hall", findings: ["Scuffs on the paint"] }],
          unclear: [],
        });
      return json(404, {});
    });
    renderIt(<DepositPanel leaseId="l1" currency="USD" />, fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Suggest from inspections and repairs" }));
    expect(await screen.findByDisplayValue("Kitchen: burn mark on the counter")).toBeInTheDocument();
    expect(screen.getByText(/Ordinary wear, not deductible: Hall/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();       // the kitchen has no cost yet
    await userEvent.type(screen.getAllByLabelText("Amount")[0]!, "100");
    await userEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByText("$150.00")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Issue statement" })).toBeEnabled());
    const preview = call(fetchMock, "preview=true");
    expect(JSON.parse(String(preview?.[1]?.body))).toEqual({
      currency: "USD",
      lines: [
        { kind: "DAMAGE", description: "Kitchen: burn mark on the counter", amount: "100" },
        { kind: "DAMAGE", description: "Repair: Broken bedroom door", amount: "250" },
      ],
    });
  });
});
