import React from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../services/runtime";
import { connectWallet, disconnectWallet } from "../services/wallet";
import { useApp, useAuth } from "../state/store";
import { date, percent } from "../domain/format";
import {
  Button,
  Card,
  Disclosure,
  color,
  ErrorBox,
  Loading,
  Page,
  T,
  Title,
  styles,
} from "../components/ui";
import { SignInRequired } from "./Agents";
export function WalletScreen() {
  const session = useAuth((s) => s.session),
    app = useApp();
  const connect = useMutation({ mutationFn: connectWallet }),
    disconnect = useMutation({ mutationFn: disconnectWallet });
  const holdings = useQuery({
    queryKey: ["private", session?.pubkey, "holdings"],
    queryFn: api.holdings,
    enabled: !!session,
  });
  return (
    <Page>
      <Title
        title="Wallet"
        sub={
          session
            ? "Manage your holdings and alerts."
            : "Sign a message in your wallet to connect."
        }
      />
      <Card>
        {session ? (
          <>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <View
                style={{
                  padding: 12,
                  borderRadius: 16,
                  backgroundColor: "#233C33",
                }}
              >
                <Ionicons name="wallet-outline" color={color.mint} size={24} />
              </View>
              <View style={{ flex: 1 }}>
                <T muted>Connected account</T>
                <Text style={styles.h2}>
                  {session.pubkey.slice(0, 6)}…{session.pubkey.slice(-6)}
                </Text>
              </View>
            </View>
            <Disclosure title="Account details">
              <Text selectable style={styles.muted}>
                {session.pubkey}
              </Text>
              <T muted>Session expires {date(session.expires_at)}</T>
              <Button
                title="Disconnect wallet"
                secondary
                busy={disconnect.isPending}
                onPress={() => disconnect.mutate()}
              />
            </Disclosure>
          </>
        ) : (
          <>
            <T muted>Use an MWA-compatible wallet on your Seeker.</T>
            <Button
              title="Connect wallet →"
              busy={connect.isPending}
              onPress={() => connect.mutate()}
            />
          </>
        )}
        <ErrorBox error={connect.error || disconnect.error} />
      </Card>
      <Button
        title="Notification settings"
        secondary
        onPress={() => app.go("NotificationSettings")}
      />
      {session && (
        <>
          <Text style={styles.h2}>Your tokens</Text>
          <Button
            title="Refresh holdings"
            secondary
            onPress={() => void holdings.refetch()}
          />
          {holdings.isPending && <Loading />}
          <ErrorBox error={holdings.error || holdings.data?.rpc_error} />
          {holdings.data?.snapshot_error && (
            <T muted>{holdings.data.snapshot_error}</T>
          )}
          {!holdings.data?.rpc_error &&
            holdings.data?.holdings.length === 0 && (
              <T>No positive SPL or Token-2022 balances returned.</T>
            )}
          {holdings.data?.holdings.map((h) => (
            <Card key={h.mint}>
              <Text style={styles.h2}>
                {h.symbol ??
                  (holdings.data?.snapshot_error
                    ? "Wallet token"
                    : "Unlisted token")}
              </Text>
              <T>{h.amount} tokens</T>
              <Text selectable style={styles.muted}>
                {h.mint}
              </Text>
              {h.pool_address ? (
                <Button
                  title="View pool"
                  secondary
                  onPress={() => {
                    app.set({
                      poolAddress: h.pool_address,
                      selected: null,
                      poolTimeframe: "15m",
                    });
                    app.go("Token");
                  }}
                />
              ) : holdings.data?.snapshot_error ? null : (
                <T muted>
                  No trading pool in the Core snapshot. The token is still in
                  your wallet.
                </T>
              )}
            </Card>
          ))}
          <Button
            title="Create agent for my holdings"
            disabled={!app.query || !!holdings.data?.rpc_error}
            onPress={() => {
              app.set({ editAgent: null, fromHoldings: true });
              app.go("AgentEditor");
            }}
          />
          {!app.query && (
            <T muted>
              First review a search or draw a pattern, then apply it to your
              holdings.
            </T>
          )}
        </>
      )}
      <Card>
        <T muted>Backend</T>
        <Text selectable style={styles.muted}>
          {api.baseUrl || "Not configured — set EXPO_PUBLIC_API_URL"}
        </Text>
        <T muted>Solana Surf 0.1.0 · Mainnet market data by CoinGecko</T>
      </Card>
    </Page>
  );
}
export function NotificationsScreen() {
  const session = useAuth((s) => s.session),
    app = useApp();
  const inbox = useQuery({
    queryKey: ["private", session?.pubkey, "notifications"],
    queryFn: api.notifications,
    enabled: !!session,
    refetchInterval: 30000,
  });
  return (
    <Page>
      <Title
        title="Notifications"
        sub="New matches from your monitoring agents."
      />
      <Button
        title="Notification settings"
        secondary
        onPress={() => app.go("NotificationSettings")}
      />
      {!session ? (
        <SignInRequired />
      ) : (
        <>
          <Button
            title="Refresh inbox"
            secondary
            onPress={() => void inbox.refetch()}
          />
          <ErrorBox error={inbox.error} />
          {inbox.isPending && <Loading />}
          {inbox.data?.length === 0 && (
            <Card>
              <T>No alerts yet. Your agents will add new matches here.</T>
            </Card>
          )}
          {inbox.data?.map((n) => (
            <Card key={n.id}>
              <Text style={styles.h2}>
                {n.agent_name}: {n.symbol}
              </Text>
              <T>
                {n.similarity != null
                  ? `${percent(n.similarity)} shape similarity`
                  : "Conditions matched"}
              </T>
              <T muted>
                {date(n.created_at)} · {n.source}
              </T>
              <Button
                title="Open match →"
                secondary
                onPress={() => {
                  app.set({
                    poolAddress: n.pool_address,
                    poolTimeframe: n.timeframe,
                    selected: n.match,
                    query: n.query,
                  });
                  app.go("Token");
                }}
              />
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
