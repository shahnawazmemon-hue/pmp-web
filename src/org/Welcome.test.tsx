import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { Welcome } from "./Welcome";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function renderWelcome(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>, onCreated = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ApiProvider client={new ApiClient("", { token: () => "t", orgId: () => undefined }, fetchMock)}>
        <Welcome onCreated={onCreated} />
      </ApiProvider>
    </QueryClientProvider>,
  );
  return onCreated;
}

describe("Welcome", () => {
  it("asks what brings someone here, once, and sets a landlord up with an organization", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) =>
      init?.method === "PUT" ? json(200, { intent: "MANAGER" }) : json(200, {}),
    );
    renderWelcome(fetchMock);
    await userEvent.click(await screen.findByRole("button", { name: /I manage rentals/ }));
    expect(await screen.findByLabelText("Organization name")).toBeInTheDocument();
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ intent: "MANAGER" });
  });

  it("lets a tenant join with the code their landlord gave", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      if (init?.method === "POST" && String(input).endsWith("/v1/invitations/accept-code")) {
        return json(200, { orgId: "org-7", orgName: "Elm Rentals", role: "MEMBER" });
      }
      return json(200, { intent: "TENANT" });
    });
    const onCreated = renderWelcome(fetchMock);
    await userEvent.type(await screen.findByLabelText("Join code"), "k7mq-4xrp");
    await userEvent.click(screen.getByRole("button", { name: "Join" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("org-7"));
    const post = fetchMock.mock.calls.find(([input]) => String(input).endsWith("/accept-code"));
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ code: "k7mq-4xrp" });
  });
});
