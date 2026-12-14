import { Buffer } from "buffer";
import { describe, expect, it } from "vitest";
import { loginSignature } from "../src/services/walletSignature";

describe("wallet login signature", () => {
  const message = Buffer.from("Sign in to Surf\nNonce: example");
  const signature = Uint8Array.from({ length: 64 }, (_, i) => i + 1);
  const expected = Buffer.from(signature).toString("base64");

  it("accepts a detached Ed25519 signature", () => {
    expect(loginSignature(message, signature)).toBe(expected);
  });

  it("extracts the signature following the exact login message", () => {
    const payload = Buffer.concat([message, signature]);
    expect(loginSignature(message, payload)).toBe(expected);
  });

  it("rejects a changed login message even if the length matches", () => {
    const payload = Buffer.concat([message, signature]);
    payload[0] = 0;
    expect(() => loginSignature(message, payload)).toThrow("different message");
  });

  it("rejects missing, truncated and oversized signatures", () => {
    const invalid = [
      undefined,
      signature.slice(1),
      Buffer.concat([message, signature, Buffer.alloc(1)]),
    ];
    for (const payload of invalid)
      expect(() => loginSignature(message, payload)).toThrow("signature format");
  });
});
