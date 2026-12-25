/**
 * The one way the console talks to the API: adds the access token and the chosen organization,
 * and turns error answers (RFC 9457 problem details) into an ApiError with the API's stable code.
 */

export class ApiError extends Error {
  readonly status: number;
  /** The API's stable error code (such as "bill.state"), when it sent one. */
  readonly code: string | undefined;
  /** For a step-up answer: how to sign in again (acr_values, such as "mfa" for two steps). */
  readonly acrValues: string | undefined;

  constructor(status: number, message: string, code?: string, acrValues?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.acrValues = acrValues;
  }
}

export interface ApiSession {
  /** The current access token, or undefined when signed out. */
  token: () => string | undefined;
  /** The organization requests act in; undefined lets the API pick the caller's only one. */
  orgId: () => string | undefined;
  /** Called on a 401: the session expired or the token was refused. */
  onUnauthorized?: () => void;
}

type Query = Record<string, string | number | boolean | null | undefined | string[]>;

export interface RequestOptions {
  /** false: send no X-Org-Id (calls about the person, not an organization, such as their memberships). */
  org?: boolean;
  /** More headers, such as an Idempotency-Key. */
  headers?: Record<string, string>;
}

export class ApiClient {
  private readonly base: string;
  private readonly session: ApiSession;
  private readonly fetchImpl: typeof fetch;

  constructor(base: string, session: ApiSession, fetchImpl: typeof fetch = (...args) => fetch(...args)) {
    this.base = base.replace(/\/$/, "");
    this.session = session;
    this.fetchImpl = fetchImpl;
  }

  get<T>(path: string, query?: Query, options?: RequestOptions): Promise<T> {
    return this.json<T>("GET", path, query, undefined, options);
  }

  post<T>(path: string, body?: unknown, query?: Query, options?: RequestOptions): Promise<T> {
    return this.json<T>("POST", path, query, body, options);
  }

  /** Files sent with the request itself (a voice note, a bank statement), for the API to read and forget. */
  postForm<T>(path: string, form: FormData, query?: Query): Promise<T> {
    return this.json<T>("POST", path, query, form);
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.json<T>("PUT", path, undefined, body);
  }

  delete(path: string): Promise<void> {
    return this.json<void>("DELETE", path);
  }

  /** A file the API generates (CSV, PDF), with the name it suggests. */
  async download(path: string, query?: Query): Promise<{ blob: Blob; filename: string }> {
    const response = await this.send("GET", path, query);
    const disposition = response.headers.get("content-disposition") ?? "";
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
    return { blob: await response.blob(), filename: match?.[1] ? decodeURIComponent(match[1]) : "download" };
  }

  url(path: string, query?: Query): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined || value === null || value === "") continue;
      if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
      else params.append(key, String(value));
    }
    const qs = params.toString();
    return `${this.base}${path}${qs ? `?${qs}` : ""}`;
  }

  private async json<T>(method: string, path: string, query?: Query, body?: unknown, options?: RequestOptions): Promise<T> {
    const response = await this.send(method, path, query, body, options);
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  private async send(method: string, path: string, query?: Query, body?: unknown, options?: RequestOptions): Promise<Response> {
    const headers = new Headers({ Accept: "application/json, */*" });
    const token = this.session.token();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const org = options?.org === false ? undefined : this.session.orgId();
    if (org) headers.set("X-Org-Id", org);
    // A form's type carries its boundary, so the browser sets it
    const form = body instanceof FormData;
    if (body !== undefined && !form) headers.set("Content-Type", "application/json");
    for (const [name, value] of Object.entries(options?.headers ?? {})) headers.set(name, value);

    const response = await this.fetchImpl(this.url(path, query), {
      method,
      headers,
      body: form ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.ok) return response;
    // Signed in too long ago for this action (OAuth step-up, RFC 9470): not an expired session, so no
    // silent sign-in; the page offers to sign in again (see SignInAgain)
    if (response.status === 401 && isStepUp(response)) {
      const error = await toError(response);
      // Admins and managers sign in with two steps: sign in again asking for a code (acr_values)
      const twoStep = acrValues(response);
      throw new ApiError(401, error.message, twoStep ? TWO_STEP : RECENT_SIGN_IN, twoStep);
    }
    if (response.status === 401) this.session.onUnauthorized?.();
    throw await toError(response);
  }
}

/** The code of an answer asking the person to sign in again before an action. */
export const RECENT_SIGN_IN = "auth.recent-sign-in";

/** The code of an answer asking an admin or manager to sign in with two steps (a code from an authenticator). */
export const TWO_STEP = "auth.two-step";

/** acr_values="mfa" in the step-up challenge: how the person must sign in. */
function acrValues(response: Response): string | undefined {
  return /acr_values="([^"]+)"/.exec(response.headers.get("WWW-Authenticate") ?? "")?.[1];
}

function isStepUp(response: Response): boolean {
  return (response.headers.get("WWW-Authenticate") ?? "").includes("insufficient_user_authentication");
}

async function toError(response: Response): Promise<ApiError> {
  let detail: string | undefined;
  let code: string | undefined;
  try {
    const problem = (await response.json()) as { detail?: string; title?: string; error?: string; code?: string };
    detail = problem.detail ?? problem.title ?? problem.error;
    code = problem.code;
  } catch {
    // not JSON: fall back to the status
  }
  return new ApiError(response.status, detail ?? defaultMessage(response.status), code);
}

function defaultMessage(status: number): string {
  switch (status) {
    case 401:
      return "Your session has ended. Sign in again.";
    case 403:
      return "You do not have access to this.";
    case 404:
      return "Not found.";
    case 409:
      return "Someone changed this in the meantime. Reload and try again.";
    default:
      return status >= 500 ? "The server had a problem. Try again in a moment." : `Request failed (${status}).`;
  }
}
