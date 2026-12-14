import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { Buffer } from "buffer";
import bs58 from "bs58";
import { api, queryClient, SESSION_KEY } from "./runtime";
import { useAuth, usePreferences } from "../state/store";
import type { Session } from "../api/types";
export async function restoreSession() {
  try {
    if (Platform.OS !== "web") {
      const raw = await SecureStore.getItemAsync(SESSION_KEY);
      if (raw) {
        const s = JSON.parse(raw) as Session;
        if (s.token && s.pubkey && Date.parse(s.expires_at) > Date.now())
          useAuth.getState().setSession(s);
        else await SecureStore.deleteItemAsync(SESSION_KEY);
      }
    }
  } catch {
    if (Platform.OS !== "web")
      await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => {});
  } finally {
    useAuth.getState().setReady();
  }
}
export async function connectWallet() {
  if (Platform.OS !== "android")
    throw new Error(
      "Connect from the Android development build on your Seeker.",
    );
  const uri = process.env.EXPO_PUBLIC_APP_IDENTITY_URI;
  if (!uri || uri === "https://example.com")
    throw new Error("Set your app identity URL before connecting a wallet.");
  const { transact } =
    await import("@solana-mobile/mobile-wallet-adapter-protocol-web3js");
  const session = await transact(async (wallet) => {
    const auth = await wallet.authorize({
      chain: process.env.EXPO_PUBLIC_SOLANA_CHAIN ?? "solana:mainnet",
      identity: { name: "Solana Surf", uri },
    });
    const account = auth.accounts[0];
    if (!account) throw new Error("No wallet account selected.");
    const pubkey = bs58.encode(Buffer.from(account.address, "base64"));
    const challenge = await api.nonce(pubkey);
    const bytes = Buffer.from(challenge.message, "utf8");
    const signed = await wallet.signMessages({
      addresses: [account.address],
      payloads: [bytes],
    });
    const payload = signed[0];
    if (!payload || payload.length !== bytes.length + 64)
      throw new Error("Unexpected wallet signature format.");
    // MWA signed payload = original message followed by its 64-byte Ed25519 signature.
    if (!Buffer.from(payload.slice(0, bytes.length)).equals(bytes))
      throw new Error("The wallet signed a different message.");
    return api.verify(
      pubkey,
      challenge.nonce,
      Buffer.from(payload.slice(bytes.length)).toString("base64"),
    );
  });
  await startSession(session);
}
async function startSession(session: Session) {
  if (Platform.OS !== "web")
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
  queryClient.removeQueries({ queryKey: ["private"] });
  useAuth.getState().setSession(session);
}
/** Username/password account created by the operator (`python -m surf.users add`). */
export async function signInWithPassword(username: string, password: string) {
  if (!username.trim() || !password)
    throw new Error("Enter your username and password.");
  await startSession(await api.login(username.trim(), password));
}
/** Ends either kind of session (wallet or password). */
export async function disconnectWallet() {
  const token =
    Platform.OS === "web"
      ? null
      : await SecureStore.getItemAsync("surf-push-token");
  // Require server acknowledgement before disconnect so a device is not left subscribed to this wallet.
  if (token) await api.devices(token, true);
  await api.request("/auth/session", "DELETE");
  await SecureStore.deleteItemAsync(SESSION_KEY);
  await SecureStore.deleteItemAsync("surf-push-token");
  useAuth.getState().setSession(null);
  queryClient.removeQueries({ queryKey: ["private"] });
  usePreferences.getState().setPrefs({ cachedRules: {} });
}
