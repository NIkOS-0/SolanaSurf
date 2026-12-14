import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "../src/api/client";
afterEach(() => vi.unstubAllGlobals());
describe("REST integration", () => {
  it("uses the actual request envelope and bearer header", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ matches: [] })));
    vi.stubGlobal("fetch", fetch);
    const api = new ApiClient("https://api.test/api/v1/", () => "test-token");
    const q = {
      mode: "analytics" as const,
      filters: {
        op: "AND" as const,
        items: [{ metric: "liquidity_usd", op: "gte" as const, value: 50000 }],
      },
    };
    await api.execute(q);
    expect(fetch.mock.calls[0]?.[0]).toBe(
      "https://api.test/api/v1/search/execute",
    );
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({ query: q });
    expect(fetch.mock.calls[0]?.[1].headers.Authorization).toBe(
      "Bearer test-token",
    );
  });
  it("clears expired sessions and never shows a server stack trace", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("secret backend stack", { status: 401 }),
        ),
    );
    const expired = vi.fn();
    const api = new ApiClient("https://api.test/api/v1", () => null, expired);
    await expect(api.agents()).rejects.toThrow("session expired");
    expect(expired).toHaveBeenCalledOnce();
  });
  it("keeps errors actionable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("fetch failed")),
    );
    const api = new ApiClient("https://api.test/api/v1", () => null);
    await expect(api.health()).rejects.toThrow("Check your connection");
  });
  it.each([
    [
      503,
      "wallet_rpc_unavailable",
      "Wallet RPC could not load all token balances",
    ],
    [422, "no_token_holdings", "no positive token balances"],
  ] as const)(
    "explains holdings failure %s",
    async (status, detail, message) => {
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValue(
            new Response(JSON.stringify({ detail }), { status }),
          ),
      );
      const api = new ApiClient("https://api.test/api/v1", () => "test-token");
      await expect(
        api.request("/agents/from-holdings", "POST", {}),
      ).rejects.toThrow(message);
    },
  );
  it("handles empty deletion responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
    );
    await expect(
      new ApiClient("https://api.test/api/v1", () => null).deleteAgent("id"),
    ).resolves.toBeUndefined();
  });
});
describe("password sign-in", () => {
  it("posts credentials to /auth/login without a bearer header", async () => {
    const session = {
      token: "t",
      expires_at: "2026-12-21T00:00:00+00:00",
      pubkey: "user:tester",
      username: "tester",
      kind: "password",
    };
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(session)));
    vi.stubGlobal("fetch", fetch);
    const api = new ApiClient("https://api.test/api/v1", () => null);
    await expect(api.login("tester", "1love@solana")).resolves.toEqual(session);
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.test/api/v1/auth/login");
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({
      username: "tester",
      password: "1love@solana",
    });
    expect(fetch.mock.calls[0]?.[1].headers.Authorization).toBeUndefined();
  });
  it("says the credentials are wrong instead of 'session expired'", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "invalid_credentials" }), {
          status: 401,
        }),
      ),
    );
    const expired = vi.fn();
    const api = new ApiClient("https://api.test/api/v1", () => null, expired);
    await expect(api.login("tester", "nope")).rejects.toThrow(
      "Wrong username or password.",
    );
    expect(expired).not.toHaveBeenCalled();
  });
  it("explains the lockout after too many attempts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "too_many_sign_in_attempts" }), {
          status: 429,
        }),
      ),
    );
    const api = new ApiClient("https://api.test/api/v1", () => null);
    await expect(api.login("tester", "x")).rejects.toThrow(
      "Too many sign-in attempts",
    );
  });
  it("tells a password account that holdings need a wallet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "wallet_required" }), {
          status: 409,
        }),
      ),
    );
    const api = new ApiClient("https://api.test/api/v1", () => "t");
    await expect(api.holdings()).rejects.toThrow("Sign in with a wallet");
  });
});
