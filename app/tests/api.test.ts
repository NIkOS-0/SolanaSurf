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
