import { describe, expect, it, vi } from "vitest";
import { ApiClient, ApiError, RECENT_SIGN_IN, TWO_STEP } from "./client";

function respond(status: number, body?: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

describe("ApiClient", () => {
  it("sends the token and the organization", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(200, [{ id: "b1" }]));
    const api = new ApiClient("", { token: () => "t0k", orgId: () => "org-1" }, fetchMock);

    await expect(api.get("/v1/bills", { status: "PAID", vendorId: undefined })).resolves.toEqual([{ id: "b1" }]);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/v1/bills?status=PAID");
    const headers = init.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer t0k");
    expect(headers.get("X-Org-Id")).toBe("org-1");
  });

  it("leaves the organization out when asked", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(200, []));
    const api = new ApiClient("", { token: () => "t", orgId: () => "org-1" }, fetchMock);
    await api.get("/v1/me/organizations", undefined, { org: false });
    expect((fetchMock.mock.calls[0]![1].headers as Headers).has("X-Org-Id")).toBe(false);
  });

  it("asks to sign in again, instead of ending the session, when an action needs a recent sign-in", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(
      respond(
        401,
        { detail: "For your security, sign in again to pay a bill.", code: "auth.recent-sign-in" },
        { "WWW-Authenticate": 'Bearer error="insufficient_user_authentication", max_age=300' },
      ),
    );
    const api = new ApiClient("", { token: () => "t", orgId: () => "org-1", onUnauthorized }, fetchMock);
    const error = await api.post("/v1/bills/b1/pay").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(RECENT_SIGN_IN);
    expect((error as ApiError).message).toBe("For your security, sign in again to pay a bill.");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("asks an admin or manager to sign in with two steps", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(
      respond(
        401,
        { detail: "Managers sign in with two steps: your password and a code from an authenticator app.", code: "auth.two-step" },
        { "WWW-Authenticate": 'Bearer error="insufficient_user_authentication", error_description="Managers sign in with two steps", acr_values="mfa"' },
      ),
    );
    const api = new ApiClient("", { token: () => "t", orgId: () => "org-1", onUnauthorized }, fetchMock);
    const error = (await api.get("/v1/properties").catch((e: unknown) => e)) as ApiError;
    expect(error.code).toBe(TWO_STEP);
    expect(error.acrValues).toBe("mfa");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("ends the session on any other 401", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(respond(401, undefined, { "WWW-Authenticate": 'Bearer error="invalid_token"' }));
    const api = new ApiClient("", { token: () => "t", orgId: () => "org-1", onUnauthorized }, fetchMock);
    await expect(api.get("/v1/bills")).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("repeats list parameters", () => {
    const api = new ApiClient("", { token: () => undefined, orgId: () => undefined });
    expect(api.url("/v1/reports/rent-roll", { propertyId: ["a", "b"] })).toBe("/v1/reports/rent-roll?propertyId=a&propertyId=b");
  });

  it("turns problem details into an ApiError with the API's code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(409, { detail: "Approve the bill before paying it", code: "bill.state" }));
    const api = new ApiClient("", { token: () => "t", orgId: () => undefined }, fetchMock);

    const error = await api.post("/v1/bills/b1/pay").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: "bill.state", message: "Approve the bill before paying it" });
  });

  it("asks to sign in again on a 401", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    const api = new ApiClient("", { token: () => "old", orgId: () => undefined, onUnauthorized }, fetchMock);
    await expect(api.get("/v1/bills")).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("names downloads as the API suggests", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("a,b\r\n", { status: 200, headers: { "content-disposition": 'attachment; filename="rent-roll-2027-04-15.csv"' } }));
    const api = new ApiClient("", { token: () => "t", orgId: () => undefined }, fetchMock);
    const file = await api.download("/v1/reports/rent-roll", { format: "csv" });
    expect(file.filename).toBe("rent-roll-2027-04-15.csv");
  });
});
