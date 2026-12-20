import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { AuthContext } from "react-oidc-context";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { ScreeningPage } from "./ScreeningPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const waiting = {
  id: "s1", listingTitle: "12 Elm St", checks: ["CREDIT", "EVICTION", "IDENTITY", "CRIMINAL"],
  fee: { amount: 40, currency: "USD" }, status: "AWAITING_APPLICANT", requestedAt: "2026-12-20T10:00:00Z",
  expiresAt: "2027-01-03T10:00:00Z",
  disclosure: { version: "2026-12", provider: "test", providerContact: "Sample Screening Service", text: "The property manager will get a consumer report about you." },
};

function renderPage(fetchMock: typeof fetch) {
  const client = new ApiClient("", { token: () => "t", orgId: () => undefined }, fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <AuthContext.Provider value={{ isAuthenticated: true, signinRedirect: vi.fn() } as never}>
          <MemoryRouter initialEntries={["/homes/screenings/s1"]}>
            <Routes>
              <Route path="/homes/screenings/:id" element={<ScreeningPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe("ScreeningPage", () => {
  it("shows the disclosure, takes the applicant's details and consent, and pays the fee", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const path = new URL(String(input), "http://x").pathname;
      if (path === "/v1/me/screenings/s1/card-setup") return json(200, { provider: "fake" });
      if (path === "/v1/me/screenings/s1/consent") return json(200, { ...waiting, status: "PAID" });
      if (path === "/v1/me/screenings/s1") return json(200, waiting);
      return json(404, {});
    });
    renderPage(fetchMock);

    expect(await screen.findByText(/consumer report about you/)).toBeInTheDocument();
    expect(screen.getByText(/The fee is \$40\.00/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("First name"), "Sam");
    await user.type(screen.getByLabelText("Last name"), "Rivera");
    await user.type(screen.getByLabelText("Date of birth"), "1990-05-01");
    await user.type(screen.getByLabelText("Social Security number"), "123-45-6789");
    await user.type(screen.getByLabelText("Current street address"), "12 Elm St");
    await user.type(screen.getByLabelText("City"), "Springfield");
    await user.type(screen.getByLabelText("State"), "IL");
    await user.type(screen.getByLabelText("ZIP"), "62704");
    await user.click(screen.getByLabelText(/authorize this screening/));
    await user.type(screen.getByLabelText("Sign by typing your full name"), "Sam Rivera");
    await user.click(await screen.findByRole("button", { name: "Agree and pay $40.00" }));

    expect(await screen.findByText(/preparing the report/)).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([input]) => String(input).endsWith("/consent"));
    const body = JSON.parse(String(post?.[1]?.body));
    expect(body).toMatchObject({ agree: true, ssn: "123-45-6789", state: "IL", providerToken: "fake_tok_visa", signature: "Sam Rivera" });
    expect(new Headers(post?.[1]?.headers).get("Idempotency-Key")).toBeTruthy();
    expect(new Headers(post?.[1]?.headers).get("X-Org-Id")).toBeNull();
  });
});
