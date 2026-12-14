import type {
  Agent,
  AgentInput,
  CompileResult,
  Health,
  Holding,
  Metric,
  Notice,
  Pool,
  Query,
  Run,
  SearchResult,
  Session,
  Template,
  Timeframe,
} from "./types";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const messages: Record<number, string> = {
  401: "Your session expired. Sign in again.",
  404: "This item is no longer available.",
  409: "The agent limit has been reached. Remove an agent and try again.",
  422: "Check your conditions and try again.",
  429: "The API budget is temporarily exhausted. Try again later.",
  503: "The service is temporarily unavailable. You can still use drawn or library queries when the text compiler is offline.",
};
export class ApiClient {
  constructor(
    readonly baseUrl: string,
    private getToken: () => string | null,
    private unauthorized: () => void = () => {},
  ) {}
  async request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    if (!/^https?:\/\//.test(this.baseUrl))
      throw new ApiError(
        0,
        "Set EXPO_PUBLIC_API_URL to your Surf backend URL.",
      );
    const controller = new AbortController(),
      timeout = setTimeout(() => controller.abort(), 90000);
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort);
    if (signal?.aborted) abort();
    try {
      const token = this.getToken();
      const r = await fetch(this.baseUrl.replace(/\/$/, "") + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      if (!r.ok) {
        const signIn = path === "/auth/login";
        if (r.status === 401 && !signIn && token === this.getToken())
          this.unauthorized();
        let message =
          messages[r.status] ?? "The request could not be completed.";
        const detail =
          signIn || r.status === 409
            ? (
                (await r
                  .clone()
                  .json()
                  .catch(() => null)) as { detail?: string } | null
              )?.detail
            : undefined;
        if (signIn && r.status === 401) message = "Wrong username or password.";
        if (detail === "too_many_sign_in_attempts")
          message = "Too many sign-in attempts. Wait 15 minutes and try again.";
        if (detail === "wallet_required")
          message = "Sign in with a wallet to see token holdings.";
        if (r.status === 409 && path === "/devices")
          message =
            "This phone is linked to another wallet. Disable push in that wallet first.";
        if (
          r.status === 429 &&
          r.headers.has("Retry-After") &&
          detail !== "too_many_sign_in_attempts"
        )
          message = "Too many requests. Please wait a minute and try again.";
        if (
          path === "/agents/from-holdings" &&
          (r.status === 503 || r.status === 422)
        ) {
          const error = await r.json().catch(() => null);
          if (error?.detail === "wallet_rpc_unavailable")
            message =
              "Wallet RPC could not load all token balances. Try again.";
          if (error?.detail === "no_token_holdings")
            message = "Your wallet has no positive token balances to monitor.";
        }
        throw new ApiError(r.status, message);
      }
      return r.status === 204 ? (undefined as T) : ((await r.json()) as T);
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(
        0,
        controller.signal.aborted
          ? "The request timed out or was cancelled."
          : "Unable to reach Surf. Check your connection and backend URL.",
      );
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
    }
  }
  metrics = (signal?: AbortSignal) =>
    this.request<Metric[]>("/metrics", "GET", undefined, signal);
  patterns = (signal?: AbortSignal) =>
    this.request<Template[]>("/patterns", "GET", undefined, signal);
  health = (signal?: AbortSignal) =>
    this.request<Health>("/health", "GET", undefined, signal);
  compile = (text: string) =>
    this.request<CompileResult>("/search/compile", "POST", {
      text: text.trim(),
    });
  execute = (query: Query) =>
    this.request<SearchResult>("/search/execute", "POST", { query });
  pool = (address: string, tf: Timeframe, signal?: AbortSignal) =>
    this.request<Pool>(
      `/pools/${encodeURIComponent(address)}?tf=${tf}`,
      "GET",
      undefined,
      signal,
    );
  nonce = (pubkey: string) =>
    this.request<{ nonce: string; message: string; expires_at: string }>(
      "/auth/nonce",
      "POST",
      { pubkey },
    );
  verify = (pubkey: string, nonce: string, signature: string) =>
    this.request<Session>("/auth/verify", "POST", { pubkey, nonce, signature });
  login = (username: string, password: string) =>
    this.request<Session>("/auth/login", "POST", { username, password });
  agents = () => this.request<Agent[]>("/agents");
  createAgent = (input: AgentInput, holdings = false) =>
    this.request<Agent>(
      holdings ? "/agents/from-holdings" : "/agents",
      "POST",
      input,
    );
  patchAgent = (
    id: string,
    input: Partial<AgentInput> & { active?: boolean; push_enabled?: boolean },
  ) => this.request<Agent>(`/agents/${encodeURIComponent(id)}`, "PATCH", input);
  deleteAgent = (id: string) =>
    this.request<void>(`/agents/${encodeURIComponent(id)}`, "DELETE");
  runs = (id: string) =>
    this.request<Run[]>(`/agents/${encodeURIComponent(id)}/runs`);
  holdings = () =>
    this.request<{
      holdings: Holding[];
      rpc_error: string | null;
      snapshot_error?: string | null;
    }>("/wallet/holdings");
  devices = (expo_token: string, remove = false) =>
    this.request<void>("/devices", remove ? "DELETE" : "POST", { expo_token });
  deviceStatus = (expo_token: string) =>
    this.request<{ registered: boolean }>("/devices/status", "POST", {
      expo_token,
    });
  notifications = () => this.request<Notice[]>("/notifications");
  notification = (id: string) =>
    this.request<Notice>(`/notifications/${encodeURIComponent(id)}`);
}
