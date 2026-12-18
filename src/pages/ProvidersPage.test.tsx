import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { Provider } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { ProvidersPage } from "./ProvidersPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const waiting: Provider = {
  id: "p1", userSubject: "sub-1", businessName: "Northern Pipes", contactName: "Sam Rivera", phone: "+19075550100",
  trades: ["PLUMBING"], baseLatitude: 61.2, baseLongitude: -149.9, serviceRadiusKm: 40,
  licenseNumber: "AK-PL-1234", licenseRegion: "AK", licenseExpiresOn: "2030-12-31",
  insuranceCarrier: "Acme Mutual", insurancePolicy: "GL-998877", insuranceExpiresOn: "2030-12-31",
  status: "SUBMITTED", available: false, rating: 0, ratingCount: 0, createdAt: "2026-12-17T10:00:00Z",
};

function renderPage(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role: "ADMIN" as const };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <OrgContext.Provider value={{ org: membership, memberships: [membership], switchTo: () => {}, isStaff: true, canManage: true }}>
          <ProvidersPage />
        </OrgContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

function posted(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>, path: string) {
  const call = fetchMock.mock.calls.find(([input, init]) => init?.method === "POST" && String(input).endsWith(path));
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
}

describe("ProvidersPage", () => {
  it("lets a reviewer check a provider's papers and verify them", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/marketplace/admin")) return json(200, { admin: true });
      if (init?.method === "POST") return json(200, { ...waiting, status: "VERIFIED" });
      if (url.includes("/v1/marketplace/fees")) return json(200, []);
      if (url.includes("/certificates")) return json(200, []);
      if (url.includes("/v1/marketplace/providers")) return json(200, [waiting]);
      return json(404, { status: 404 });
    });
    renderPage(fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Review" }));
    expect(screen.getByText("AK-PL-1234")).toBeInTheDocument();
    expect(screen.getByText("GL-998877")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Note (optional, the provider sees it)"), "Licence checked");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    await waitFor(() => expect(posted(fetchMock, "/v1/marketplace/providers/p1/verify")).toEqual({ note: "Licence checked" }));
  });

  it("has a certificate read and compared with the provider's details", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/marketplace/admin")) return json(200, { admin: true });
      if (url.endsWith("/v1/assistant")) return json(200, { enabled: true, model: "test" });
      if (init?.method === "POST" && url.includes("/v1/assistant/check-certificate/p1/d1"))
        return json(200, {
          providerId: "p1", documentId: "d1", kind: "LICENSE", expiresOn: "2026-06-30", expired: true,
          fields: [
            { label: "Name", stated: "Northern Pipes", read: "NORTHERN PIPES LLC", result: "MATCH" },
            { label: "Licence number", stated: "AK-PL-1234", read: "AK-PL-1243", result: "DIFFERENT" },
          ],
          notes: ["The certificate expired on 2026-06-30."],
        });
      if (url.includes("/v1/marketplace/fees")) return json(200, []);
      if (url.endsWith("/certificates"))
        return json(200, [{ documentId: "d1", kind: "LICENSE", fileName: "licence.pdf", contentType: "application/pdf",
          status: "AVAILABLE", addedAt: "2026-12-17T10:00:00Z" }]);
      if (url.includes("/v1/marketplace/providers")) return json(200, [waiting]);
      return json(404, { status: 404 });
    });
    renderPage(fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Review" }));
    expect(await screen.findByText(/licence\.pdf/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Check against the details" }));
    expect(await screen.findByText("AK-PL-1243")).toBeInTheDocument();
    expect(screen.getByText("Different")).toBeInTheDocument();
    expect(screen.getByText("Matches")).toBeInTheDocument();
    expect(screen.getByText("The certificate expired on 2026-06-30.")).toBeInTheDocument();
  });

  it("turns a provider down only with a reason", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/marketplace/admin")) return json(200, { admin: true });
      if (init?.method === "POST") return json(200, { ...waiting, status: "REJECTED" });
      if (url.includes("/v1/marketplace/fees")) return json(200, []);
      if (url.includes("/certificates")) return json(200, []);
      if (url.includes("/v1/marketplace/providers")) return json(200, [waiting]);
      return json(404, { status: 404 });
    });
    renderPage(fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: "Review" }));
    await userEvent.click(screen.getByRole("button", { name: "Turn down" }));
    const submit = screen.getByRole("button", { name: "Turn down" });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Why? The provider sees this."), "Licence not on the state register");
    await userEvent.click(submit);
    await waitFor(() =>
      expect(posted(fetchMock, "/v1/marketplace/providers/p1/reject")).toEqual({ reason: "Licence not on the state register" }),
    );
  });

  it("shows nothing to people who don't review providers", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).endsWith("/v1/marketplace/admin") ? json(200, { admin: false }) : json(403, { status: 403 }),
    );
    renderPage(fetchMock);
    expect(await screen.findByText("Only the platform's reviewers can see marketplace providers.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/v1/marketplace/providers"))).toBe(false);
  });
});
