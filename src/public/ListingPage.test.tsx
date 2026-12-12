import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { AuthContext } from "react-oidc-context";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { ListingPage } from "./ListingPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const listing = {
  id: "u1", propertyId: "p1", unitLabel: "Main", line1: "233 S Wacker Dr", city: "Chicago", region: "IL", postalCode: "60606",
  countryCode: "US", latitude: 41.8789, longitude: -87.6359, type: "APARTMENT", bedrooms: 2, bathrooms: 1, areaSqFt: 900,
  askingRent: 2100, currency: "USD", availableFrom: "2027-02-01", description: "Bright corner flat",
  amenities: ["PARKING", "DISHWASHER"], pets: "CATS", smokingAllowed: false, utilitiesIncluded: ["WATER"],
  media: [
    { documentId: "d1", kind: "PHOTO", caption: "Living room", displayUrl: "https://files/d1-display", thumbUrl: "https://files/d1-thumb" },
    { documentId: "d2", kind: "VIDEO", caption: "Walk-through", url: "https://files/d2.mp4" },
  ],
};

function renderPage(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) {
  const client = new ApiClient("", { token: () => undefined, orgId: () => undefined }, fetchMock);
  const auth = { isAuthenticated: false, signinRedirect: vi.fn() } as never;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <AuthContext.Provider value={auth}>
          <MemoryRouter initialEntries={["/homes/u1"]}>
            <Routes>
              <Route path="/homes/:unitId" element={<ListingPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe("ListingPage", () => {
  it("shows the home, its gallery, amenities, what is nearby, and takes a tour request", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const path = new URL(String(input), "http://x").pathname;
      if (init?.method === "POST") return json(202, { received: true });
      if (path === "/v1/listings/u1") return json(200, listing);
      if (path === "/v1/listings/u1/nearby")
        return json(200, {
          attribution: "© OpenStreetMap contributors",
          places: [{ name: "Lincoln Elementary", category: "SCHOOL", kind: "school", latitude: 41.88, longitude: -87.63, distanceM: 450 }],
        });
      return json(404, {});
    });
    renderPage(fetchMock);

    expect(await screen.findByRole("heading", { name: "233 S Wacker Dr" })).toBeInTheDocument();
    expect(screen.getByText("$2,100.00")).toBeInTheDocument();
    expect(screen.getByAltText("Living room")).toHaveAttribute("src", "https://files/d1-display");
    expect(screen.getByText("Parking")).toBeInTheDocument();
    expect(screen.getByText("Cats allowed")).toBeInTheDocument();
    expect(await screen.findByText("Lincoln Elementary")).toBeInTheDocument();
    expect(screen.getByText(/450 m/)).toBeInTheDocument();

    // The video plays in place
    await userEvent.click(screen.getByRole("button", { name: /Video 2/ }));
    expect(screen.getByLabelText("Walk-through")).toHaveAttribute("src", "https://files/d2.mp4");

    // A tour, without an account
    await userEvent.type(screen.getByLabelText("Name"), "Ana Lima");
    await userEvent.type(screen.getByLabelText("Email"), "ana@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Request a tour" }));
    expect(await screen.findByText("Tour requested")).toBeInTheDocument();
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([input, init]) => init?.method === "POST" && String(input).endsWith("/v1/listings/u1/tour-requests"))).toBe(true),
    );
    // Applying needs an account
    expect(screen.getByRole("button", { name: "Sign in to apply" })).toBeInTheDocument();
  });

  it("says when a home is no longer listed", async () => {
    renderPage(vi.fn<typeof fetch>().mockResolvedValue(json(404, { status: 404 })));
    expect(await screen.findByText("This home is no longer listed")).toBeInTheDocument();
  });
});
