import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { OrgContext } from "../org/OrgProvider";
import { InspectionsPanel } from "./Inspections";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const photo = (id: string, room: string, at: string) => ({ documentId: id, room, addedBy: "x", addedAt: at });
const inspections = [
  { id: "i1", leaseId: "l1", kind: "MOVE_IN", startedBy: "t", startedAt: "2026-06-01T10:00:00Z", completedBy: "t",
    completedAt: "2026-06-01T11:00:00Z", photos: [photo("d1", "Kitchen", "2026-06-01T10:05:00Z")] },
  { id: "i2", leaseId: "l1", kind: "MOVE_OUT", startedBy: "m", startedAt: "2027-05-31T10:00:00Z",
    photos: [photo("d2", "Kitchen", "2027-05-31T10:05:00Z")] },
];

function setUp() {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith("/v1/assistant")) return json(200, { enabled: true });
    if (url.endsWith("/v1/leases/l1/inspections")) return json(200, inspections);
    if (url.includes("/download")) return json(200, { url: "https://files/x.jpg", expiresAt: "2027-06-01T00:00:00Z" });
    if (url.endsWith("/v1/documents/uploads")) return json(201, { documentId: "d9", uploadUrl: "https://store/put", headers: {} });
    if (url === "https://store/put") return new Response(null, { status: 200 });
    if (url.endsWith("/v1/documents/d9/complete")) return json(200, { id: "d9", status: "PROCESSING" });
    if (url.endsWith("/inspections/MOVE_OUT/photos") && init?.method === "POST") return json(201, inspections[1]);
    if (url.endsWith("/v1/assistant/compare-inspections/l1")) {
      return json(200, { leaseId: "l1", model: "qwen", rooms: [
        { room: "Kitchen", verdict: "WEAR", findings: ["Small scuffs by the door"], moveIn: ["d1"], moveOut: ["d2"] }] });
    }
    return json(404, {});
  });
  vi.stubGlobal("fetch", fetchMock);
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "MANAGER" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
          <InspectionsPanel leaseId="l1" canManage />
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("InspectionsPanel", () => {
  it("shows both inspections and compares them room by room", async () => {
    setUp();
    expect(await screen.findByText(/Completed/)).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Compare move-in and move-out" }));
    expect(await screen.findByText("Ordinary wear")).toBeInTheDocument();
    expect(screen.getByText("Small scuffs by the door")).toBeInTheDocument();
  });

  it("adds photos to the open inspection under a room", async () => {
    const fetchMock = setUp();
    const room = await screen.findByLabelText("Move-out room");
    await userEvent.clear(room);
    await userEvent.type(room, "Bathroom");
    await userEvent.upload(screen.getByLabelText("Move-out photos"), new File(["x"], "bath.jpg", { type: "image/jpeg" }));
    await waitFor(() => {
      const added = fetchMock.mock.calls.find(([u, i]) => String(u).endsWith("/inspections/MOVE_OUT/photos") && i?.method === "POST");
      expect(JSON.parse(String(added?.[1]?.body))).toEqual({ documentId: "d9", room: "Bathroom", note: null });
    });
    expect(screen.queryByLabelText("Move-in photos")).not.toBeInTheDocument();   // completed: fixed
  });
});
