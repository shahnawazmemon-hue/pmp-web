import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient } from "../api/client";
import { ApiProvider } from "../api/ApiProvider";
import { StartOrganization } from "./StartOrganization";

describe("StartOrganization", () => {
  it("creates the organization and hands back its id", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "org-9", name: "Lakeview PM" }), { status: 201, headers: { "content-type": "application/json" } }),
    );
    const onCreated = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ApiProvider client={new ApiClient("", { token: () => "t", orgId: () => undefined }, fetchMock)}>
          <StartOrganization onCreated={onCreated} />
        </ApiProvider>
      </QueryClientProvider>,
    );
    const create = screen.getByRole("button", { name: "Create organization" });
    expect(create).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Organization name"), "  Lakeview PM ");
    await userEvent.click(create);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("org-9"));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain("/v1/organizations");
    expect(JSON.parse(String(init?.body))).toEqual({ name: "Lakeview PM" });
  });
});
