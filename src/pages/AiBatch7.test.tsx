import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { BankStatementPage } from "./BankStatementPage";
import { BudgetReport } from "./BudgetReport";
import { EnergyPanel } from "./EnergyPanel";
import { VoiceNote } from "./VoiceNote";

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

afterEach(() => vi.unstubAllGlobals());

describe("voice note", () => {
  it("records, fills in the form, and turns the microphone off", async () => {
    const off = vi.fn();
    class Recorder {
      state = "inactive";
      mimeType = "audio/webm;codecs=opus";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      stream: unknown;
      constructor(stream: unknown) {
        this.stream = stream;
      }
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["sound"]) });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", Recorder);
    vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: off }] }) } });
    const onDraft = vi.fn();
    const draft = { transcript: "the sink leaks", title: "Leaking sink", description: "The sink leaks.", trade: "PLUMBING", urgency: "URGENT" };
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => json(200, draft));
    renderIt(<VoiceNote propertyId="p1" onDraft={onDraft} />, fetchMock);
    await userEvent.click(screen.getByRole("button", { name: "Say it instead" }));
    await userEvent.click(await screen.findByRole("button", { name: /Stop/ }));
    expect(await screen.findByText(/the sink leaks/)).toBeInTheDocument();
    expect(onDraft.mock.calls[0]?.[0]).toEqual(draft);
    expect(off).toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("/v1/assistant/voice-repair?propertyId=p1");
    expect(((init?.body as FormData).get("audio") as File).type).toBe("audio/webm;codecs=opus");
    expect(new Headers(init?.headers).get("content-type")).toBeNull(); // the browser adds the boundary
  });

  it("isn't offered where the browser can't record", () => {
    renderIt(<VoiceNote propertyId="p1" onDraft={() => {}} />, vi.fn<typeof fetch>());
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("energy", () => {
  it("gives a range with its source, and no figure where there isn't one", async () => {
    renderIt(
      <EnergyPanel />,
      vi.fn<typeof fetch>().mockImplementation(async () =>
        json(200, {
          currency: "USD", electricity: 1800, needs: ["Add your gas bills."],
          ideas: [
            { title: "A heat pump water heater", detail: "Yours is 14.", low: 376, high: 630, source: "ENERGY STAR", sourceUrl: "https://www.energystar.gov/x" },
            { title: "Your furnace is past its usual life", detail: "Have it serviced." },
          ],
        }),
      ),
    );
    expect(await screen.findByText("$376.00 to $630.00 a year")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ENERGY STAR" })).toHaveAttribute("href", "https://www.energystar.gov/x");
    expect(screen.getAllByText(/a year$/)).toHaveLength(1);
  });
});

describe("budget", () => {
  it("works out a what-if and explains it", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const q = new URL(String(input), "http://x").searchParams;
      const more = Number(q.get("rentChange"));
      return json(200, {
        year: Number(q.get("year")), currency: "USD", rent: 12000, vacancyLoss: 600, income: 11400 + more * 100, repairs: 1000, replacements: 0,
        net: 10400 + more * 100, months: [], byProperty: [], noCost: [], lastYearIncome: 11000, lastYearExpenses: 900, drivers: ["Rent of $12,000."],
        ...(q.get("explain") ? { explanation: "Rent carries it.", model: "m" } : {}),
      });
    });
    renderIt(<BudgetReport />, fetchMock);
    expect(await screen.findByText("$10,400.00")).toBeInTheDocument();
    const rent = screen.getByLabelText("Rent change at renewal, %");
    await userEvent.clear(rent);
    await userEvent.type(rent, "5");
    expect(await screen.findByText("$10,900.00")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Explain it" }));
    expect(await screen.findByText("Rent carries it.")).toBeInTheDocument();
    await userEvent.type(rent, "00");
    expect(screen.getByText("Give a percentage from -50 to 50.")).toBeInTheDocument();
  });
});

describe("bank statement", () => {
  it("marks a bill paid on the bank's date only when the person says so", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith("/v1/bank-statements/match"))
        return json(200, {
          from: "2026-12-01", to: "2026-12-20", recorded: 0, toConfirm: 2, unknown: 1, notOnStatement: [], notes: [],
          rows: [
            { date: "2026-12-03", description: "ACH QUICK PLUMBING", amount: -310, status: "TO_CONFIRM", sure: true, action: "RECORD_BILL",
              entry: { kind: "BILL", id: "b1", who: "Quick Plumbing", what: "Vendor bill", amount: -310, on: "2026-11-20" } },
            { date: "2026-12-04", description: "CHECK 1042", amount: -90, status: "TO_CONFIRM", sure: false, action: "APPROVE_FIRST",
              entry: { kind: "BILL", id: "b2", who: "Bright Painters", what: "Vendor bill", amount: -90, on: "2026-12-01" } },
            { date: "2026-12-05", description: "CORNER GROCERY", amount: -54.1, status: "UNKNOWN", sure: false, action: "NONE" },
          ],
        });
      return json(200, {});
    });
    renderIt(<BankStatementPage />, fetchMock);
    await userEvent.upload(screen.getByLabelText("Statement file"), new File(["Date,Amount"], "dec.csv", { type: "text/csv" }));
    expect(await screen.findByText("Quick Plumbing")).toBeInTheDocument();
    expect(screen.getByText("Same amount, check the name")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Approve it first" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1); // nothing recorded yet
    await userEvent.click(screen.getByRole("button", { name: "Mark paid" }));
    expect(await screen.findByText("Marked paid")).toBeInTheDocument();
    const paid = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/v1/bills/b1/record-payment"));
    expect(JSON.parse(String(paid?.[1]?.body))).toEqual({ method: "BANK_TRANSFER", reference: "ACH QUICK PLUMBING", paidOn: "2026-12-03" });
    await userEvent.click(screen.getByRole("tab", { name: "Not on record" }));
    await waitFor(() => expect(screen.getByText("CORNER GROCERY")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: "To confirm" }));
    expect(screen.getByText("Marked paid")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark paid" })).toBeNull();
  });
});
