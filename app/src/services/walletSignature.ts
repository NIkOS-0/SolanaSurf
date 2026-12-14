import { Buffer } from "buffer";

const ED25519_SIGNATURE_BYTES = 64;

export function loginSignature(
  message: Buffer,
  payload: Uint8Array | undefined,
): string {
  // MWA wallets may return a detached signature or append it to the message.
  if (payload?.length === ED25519_SIGNATURE_BYTES)
    return Buffer.from(payload).toString("base64");
  if (!payload || payload.length !== message.length + ED25519_SIGNATURE_BYTES)
    throw new Error(
      `Unexpected wallet signature format (${payload?.length ?? 0} bytes).`,
    );
  if (!Buffer.from(payload.subarray(0, message.length)).equals(message))
    throw new Error("The wallet signed a different message.");
  return Buffer.from(payload.subarray(message.length)).toString("base64");
}
