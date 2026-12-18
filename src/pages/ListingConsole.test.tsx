import { describe, expect, it, vi, type Mock } from "vitest";
import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { AuthContext, type AuthContextProps } from "react-oidc-context";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import type { Property, Role, Unit } from "../api/types";
import { OrgContext } from "../org/OrgProvider";
import { ListingEditor } from "./ListingEditor";
import { NewPropertyPage } from "./NewPropertyPage";
import { ProspectsPage } from "./ProspectsPage";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** GETs answer from {@code routes} by path; other calls answer from {@code writes} by method and path. */
function api(routes: Record<string, unknown>, writes: Record<string, unknown> = {}) {
  return vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = new URL(String(input), "http://x");
    const method = init?.method ?? "GET";
    if (method !== "GET") {
      const body = writes[`${method} ${url.pathname}`];
      return body === undefined ? json(200, {}) : json(200, body);
    }
    const body = routes[url.pathname];
    return body === undefined ? json(404, { status: 404 }) : json(200, body);
  });
}

function sent(fetchMock: Mock<typeof fetch>, method: string, path: string): unknown {
  const call = fetchMock.mock.calls.find(([input, init]) => init?.method === method && new URL(String(input), "http://x").pathname === path);
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
}

function renderAt(fetchMock: Mock<typeof fetch>, path: string, page: ReactNode, role: Role = "MANAGER") {
  const client = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
  const membership = { orgId: "org-1", orgName: "Lakeview", role };
  const auth = { user: { profile: { sub: "me" } } } as unknown as AuthContextProps;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={client}>
        <AuthContext.Provider value={auth}>
          <OrgContext.Provider
            value={{
              org: membership,
              memberships: [membership],
              switchTo: () => {},
              isStaff: role !== "MEMBER",
              canManage: role === "ADMIN" || role === "MANAGER",
            }}
          >
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route path={path.split("?")[0]} element={page} />
                <Route path="/properties/:id" element={<p>Property page</p>} />
              </Routes>
            </MemoryRouter>
          </OrgContext.Provider>
        </AuthContext.Provider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

const property: Property = {
  id: "p1", orgId: "org-1", line1: "233 S Wacker Dr", city: "Chicago", region: "IL", postalCode: "60606", countryCode: "US",
  latitude: 41.87, longitude: -87.63, timeZone: "America/Chicago", version: 1, createdAt: "2027-01-01T00:00:00Z", updatedAt: null,
  listing: { type: "APARTMENT", bedrooms: null, bathrooms: null, areaSqFt: null, askingRent: null, currency: null, availableFrom: null, listed: false, description: null },
};
const unit = (id: string, label: string, extra: Partial<Unit> = {}): Unit => ({
  id, propertyId: "p1", label, bedrooms: 2, bathrooms: 1, areaSqFt: 900, marketRent: 2100, currency: "USD", offline: false,
  listed: false, availableFrom: null, description: null, ...extra,
});
const photo = (id: string, name: string) => ({
  id, ownerType: "PROPERTY", ownerId: "p1", kind: "PHOTO", fileName: name, contentType: "image/jpeg", sizeBytes: 1000,
  status: "AVAILABLE", uploadedBy: "me", createdAt: "2027-01-01T00:00:00Z", availableAt: "2027-01-01T00:00:01Z", width: 800, height: 600,
});
const noDetails = { amenities: [], pets: "NONE", smokingAllowed: false, utilitiesIncluded: [] };

describe("ListingEditor", () => {
  it("lists a unit, saves amenities, and arranges the gallery", async () => {
    const fetchMock = api(
      {
        "/v1/properties/p1/listing/extras": {
          details: noDetails,
          media: [{ documentId: "d1", unitId: null, kind: "PHOTO", caption: "Front" }],
        },
        "/v1/documents": [photo("d1", "front.jpg"), photo("d2", "kitchen.jpg")],
      },
      {
        "PUT /v1/properties/p1/listing/details": { details: { ...noDetails, amenities: ["PARKING"], pets: "CATS" }, media: [] },
        "PUT /v1/properties/p1/listing/media": {
          details: noDetails,
          media: [
            { documentId: "d2", unitId: null, kind: "PHOTO", caption: "Kitchen" },
            { documentId: "d1", unitId: null, kind: "PHOTO", caption: "Front" },
          ],
        },
      },
    );
    renderAt(fetchMock, "/x", <ListingEditor property={property} units={[unit("u1", "1A"), unit("u2", "1B", { listed: true })]} canEdit />);

    // Units: list one, the other links to its public page
    expect(screen.getByRole("link", { name: "Listed ↗" })).toHaveAttribute("href", "/homes/u2");
    const row = screen.getByText("1A").closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "List" }));
    await waitFor(() =>
      expect(sent(fetchMock, "PUT", "/v1/properties/p1/units/u1/listing")).toEqual({ listed: true, availableFrom: null, description: null }),
    );

    // Amenities and policies
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByLabelText("Parking"));
    await userEvent.selectOptions(screen.getByLabelText(/^Pets/), "CATS");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent(fetchMock, "PUT", "/v1/properties/p1/listing/details")).toEqual({ ...noDetails, amenities: ["PARKING"], pets: "CATS" }),
    );

    // Gallery: add the uploaded kitchen photo, caption it, make it the cover
    await userEvent.click(await screen.findByRole("button", { name: "+ kitchen.jpg" }));
    await userEvent.type(screen.getByLabelText("Caption 2"), "Kitchen");
    await userEvent.click(screen.getAllByRole("button", { name: "Move earlier" })[1]!);
    await userEvent.click(screen.getByRole("button", { name: "Save gallery" }));
    await waitFor(() =>
      expect(sent(fetchMock, "PUT", "/v1/properties/p1/listing/media")).toEqual({
        items: [
          { documentId: "d2", unitId: null, kind: "PHOTO", caption: "Kitchen" },
          { documentId: "d1", unitId: null, kind: "PHOTO", caption: "Front" },
        ],
      }),
    );
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save gallery" })).not.toBeInTheDocument());
  });

  it("drafts an advert and suggests a cover with the assistant", async () => {
    const fetchMock = api(
      {
        "/v1/assistant": { enabled: true },
        "/v1/properties/p1/listing/extras": {
          details: noDetails,
          media: [
            { documentId: "d1", unitId: null, kind: "PHOTO", caption: "Front" },
            { documentId: "d2", unitId: null, kind: "PHOTO", caption: null },
          ],
        },
        "/v1/documents": [photo("d1", "front.jpg"), photo("d2", "kitchen.jpg")],
      },
      {
        "POST /v1/assistant/write-advert": {
          description: "A bright flat. Perfect for a young family.", highlights: ["Parking"], notes: ["Which floor?"],
          flagged: ["perfect for", "young", "family"], model: "qwen",
        },
        "POST /v1/assistant/pick-cover": {
          documentId: "d2", reason: "The kitchen is bright.", model: "qwen",
          captions: [{ documentId: "d1", caption: "Outside" }, { documentId: "d2", caption: "Kitchen" }],
        },
        "PUT /v1/properties/p1/listing/media": {
          details: noDetails,
          media: [
            { documentId: "d2", unitId: null, kind: "PHOTO", caption: "Kitchen" },
            { documentId: "d1", unitId: null, kind: "PHOTO", caption: "Front" },
          ],
        },
      },
    );
    renderAt(fetchMock, "/x", <ListingEditor property={property} units={[unit("u1", "1A")]} canEdit />);

    await userEvent.click(screen.getByRole("button", { name: "Advert" }));
    await userEvent.type(screen.getByLabelText("What to change"), "Mention parking");
    await userEvent.click(await screen.findByRole("button", { name: "Write with the assistant" }));
    expect(await screen.findByDisplayValue("A bright flat. Perfect for a young family.")).toBeInTheDocument();
    expect(screen.getByText(/perfect for, young, family/)).toBeInTheDocument();
    expect(sent(fetchMock, "POST", "/v1/assistant/write-advert")).toEqual({ propertyId: "p1", unitId: "u1", instructions: "Mention parking" });

    // The cover moves first; only the empty caption is filled; the manager still saves
    await userEvent.click(await screen.findByRole("button", { name: "Suggest a cover and captions" }));
    expect(await screen.findByText(/Cover suggested: The kitchen is bright./)).toBeInTheDocument();
    expect(screen.getByLabelText("Caption 1")).toHaveValue("Kitchen");
    expect(screen.getByLabelText("Caption 2")).toHaveValue("Front");
    await userEvent.click(screen.getByRole("button", { name: "Save gallery" }));
    await waitFor(() =>
      expect(sent(fetchMock, "PUT", "/v1/properties/p1/listing/media")).toEqual({
        items: [
          { documentId: "d2", unitId: null, kind: "PHOTO", caption: "Kitchen" },
          { documentId: "d1", unitId: null, kind: "PHOTO", caption: "Front" },
        ],
      }),
    );
  });

  it("keeps a house's advert when its type changes", async () => {
    const house = unit("u1", "Main", { listed: true, availableFrom: "2027-03-01", description: "Sunny" });
    const fetchMock = api(
      { "/v1/properties/p1/listing/extras": { details: noDetails, media: [] }, "/v1/documents": [] },
      { "PUT /v1/properties/p1/listing": property },
    );
    renderAt(fetchMock, "/x", <ListingEditor property={property} units={[house]} canEdit />);
    await userEvent.selectOptions(screen.getByLabelText(/^Property type/), "SINGLE_FAMILY");
    await waitFor(() =>
      expect(sent(fetchMock, "PUT", "/v1/properties/p1/listing")).toEqual({
        type: "SINGLE_FAMILY", bedrooms: 2, bathrooms: 1, areaSqFt: 900, askingRent: 2100, currency: "USD",
        availableFrom: "2027-03-01", listed: true, description: "Sunny",
      }),
    );
  });
});

describe("ProspectsPage", () => {
  const application = {
    id: "a1", propertyId: "p1", unitId: "u1", listingTitle: "233 S Wacker Dr, 1A, Chicago", applicant: "s1", name: "Ana Lima",
    email: "ana@example.com", phone: null, moveIn: "2027-03-01", occupants: 2, pets: "One cat", monthlyIncome: 7000,
    currency: "USD", employer: "Acme", currentAddress: null, message: "Quiet tenant", status: "SUBMITTED",
    createdAt: "2027-02-01T10:00:00Z", decidedAt: null, decidedBy: null,
  };

  it("lets a manager open and approve an application", async () => {
    const fetchMock = api({ "/v1/applications": [application] }, { "PUT /v1/applications/a1": { ...application, status: "APPROVED" } });
    renderAt(fetchMock, "/applications?open=a1", <ProspectsPage tab="applications" />);
    expect(await screen.findByText("Quiet tenant")).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(sent(fetchMock, "PUT", "/v1/applications/a1")).toEqual({ status: "APPROVED" }));
  });

  it("checks an application against the listing and sums it up", async () => {
    const fetchMock = api(
      { "/v1/applications": [application] },
      {
        "POST /v1/applications/a1/summary": {
          applicationId: "a1",
          checks: [
            { topic: "Income", verdict: "OK", text: "Monthly income is 3.5× the rent." },
            { topic: "Pets", verdict: "CHECK", text: "Has pets (\"One cat\"); the home allows none." },
          ],
          summary: "Works at Acme and wants to move in on 1 March.",
          verify: ["Income with pay slips"],
          questions: ["When could you sign?"],
          model: "qwen",
        },
      },
    );
    renderAt(fetchMock, "/applications?open=a1", <ProspectsPage tab="applications" />);
    await userEvent.click(await screen.findByRole("button", { name: "Check this application" }));
    expect(await screen.findByText("Monthly income is 3.5× the rent.")).toBeInTheDocument();
    expect(screen.getByText(/the home allows none/)).toBeInTheDocument();
    expect(screen.getByText("Works at Acme and wants to move in on 1 March.")).toBeInTheDocument();
    expect(screen.getByText("When could you sign?")).toBeInTheDocument();
    // Advice only: the application is untouched until the manager decides
    expect(fetchMock.mock.calls.some(([u, i]) => String(u).endsWith("/v1/applications/a1") && i?.method === "PUT")).toBe(false);
  });

  it("shows staff the applications without the decision buttons", async () => {
    renderAt(api({ "/v1/applications": [application] }), "/applications", <ProspectsPage tab="applications" />, "STAFF");
    expect(await screen.findByText("Ana Lima")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  });

  it("marks a tour request scheduled", async () => {
    const tour = {
      id: "t1", propertyId: "p1", unitId: "u1", listingTitle: "233 S Wacker Dr, 1A, Chicago", name: "Bo Chen",
      email: "bo@example.com", phone: null, preferredTimes: "Saturday morning", message: null, status: "NEW",
      createdAt: "2027-02-01T10:00:00Z", updatedAt: null, handledBy: null,
    };
    const fetchMock = api({ "/v1/tour-requests": [tour] });
    renderAt(fetchMock, "/tour-requests", <ProspectsPage tab="tours" />);
    expect(await screen.findByText("Saturday morning")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Scheduled" }));
    await waitFor(() => expect(sent(fetchMock, "PUT", "/v1/tour-requests/t1")).toEqual({ status: "SCHEDULED" }));
  });
});

describe("NewPropertyPage address lookup", () => {
  it("fills the position from the map, or leaves it to the API", async () => {
    const fetchMock = api({
      "/v1/places/geocode": { latitude: 41.9484, longitude: -87.6553, displayName: "Wrigley Field, Chicago" },
    });
    renderAt(fetchMock, "/properties/new", <NewPropertyPage />);
    await userEvent.type(screen.getByLabelText("Street address"), "1060 W Addison St");
    await userEvent.type(screen.getByLabelText("City"), "Chicago");
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Find on the map" }));
    expect(await screen.findByText(/Wrigley Field/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Latitude/)).toHaveValue("41.948400");
    expect(screen.getByLabelText(/^Longitude/)).toHaveValue("-87.655300");
  });
});
