import React from "react";
import { Platform, Switch, Text, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useApp, useAuth } from "../state/store";
import { api, queryClient } from "../services/runtime";
import {
  androidAlertStatus,
  disablePush,
  isPushRegistered,
  openAndroidAlertSettings,
  registerPush,
  sendTestNotification,
} from "../services/notifications";
import {
  Button,
  Card,
  color,
  ErrorBox,
  Loading,
  Page,
  styles,
  T,
  Title,
} from "../components/ui";

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        minHeight: 48,
      }}
    >
      <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={checked}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: "#417B67", false: color.border }}
        thumbColor={checked ? color.mint : color.muted}
      />
    </View>
  );
}

export function NotificationSettings() {
  const session = useAuth((s) => s.session),
    go = useApp((s) => s.go);
  const deviceKey = ["private", session?.pubkey, "push-device"];
  const agentKey = ["private", session?.pubkey, "agents"];
  const device = useQuery({
    queryKey: deviceKey,
    queryFn: isPushRegistered,
    enabled: !!session,
    staleTime: 0,
  });
  const permission = useQuery({
    queryKey: ["android-alert-permission"],
    queryFn: androidAlertStatus,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  const agents = useQuery({
    queryKey: agentKey,
    queryFn: api.agents,
    enabled: !!session,
    staleTime: 0,
  });
  const subscription = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (enabled) await registerPush();
      else await disablePush();
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: deviceKey }),
        permission.refetch(),
      ]);
    },
  });
  const mute = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api.patchAgent(id, { push_enabled: enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agentKey }),
  });
  const settings = useMutation({ mutationFn: openAndroidAlertSettings });
  const preview = useMutation({
    mutationFn: sendTestNotification,
    onSettled: () => {
      void permission.refetch();
    },
  });
  const configured = !!process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  return (
    <Page>
      <Title
        title="Notification settings"
        sub="Choose which matches reach your phone."
      />
      <Card>
        <Text style={styles.h2}>This device</Text>
        {session ? (
          <>
            {device.isPending ? (
              <Loading />
            ) : device.isError ? (
              <Button
                secondary
                title="Retry device status"
                onPress={() => void device.refetch()}
              />
            ) : (
              <Toggle
                label="Push notifications"
                checked={!!device.data}
                disabled={
                  subscription.isPending || (!configured && !device.data)
                }
                onChange={(enabled) => subscription.mutate(enabled)}
              />
            )}
            {!configured && (
              <T muted>
                Push delivery is unavailable in this build. New matches still
                appear in your inbox.
              </T>
            )}
          </>
        ) : (
          <>
            <T muted>Connect your wallet to manage match alerts.</T>
            <Button title="Connect wallet" onPress={() => go("Wallet")} />
          </>
        )}
        <ErrorBox error={device.error || subscription.error} />
        {Platform.OS === "android" && (
          <>
            <T muted>
              Android permission ·{" "}
              {permission.data ??
                (permission.isError ? "Unknown" : "Checking…")}
            </T>
            <Button
              secondary
              title="Sound, vibration & permissions"
              onPress={() => settings.mutate()}
            />
            <Button
              secondary
              title="Test notification"
              disabled={preview.isPending}
              onPress={() => preview.mutate()}
            />
            {preview.isSuccess && (
              <T muted>Test scheduled. Check your notification shade.</T>
            )}
            <ErrorBox
              error={settings.error || permission.error || preview.error}
            />
          </>
        )}
      </Card>
      {session && (
        <Card>
          <Text style={styles.h2}>Agent alerts</Text>
          <T muted>
            Choose which agents send push alerts to your registered devices.
            Matches from every agent stay in your inbox.
          </T>
          {agents.isPending && <Loading />}
          {agents.data?.map((a) => (
            <Toggle
              key={a.id}
              label={a.name}
              checked={a.push_enabled ?? true}
              disabled={mute.isPending || a.push_enabled === undefined}
              onChange={(enabled) => mute.mutate({ id: a.id, enabled })}
            />
          ))}
          {agents.data?.some((a) => a.push_enabled === undefined) && (
            <T muted>Update the backend to manage individual agent alerts.</T>
          )}
          {agents.data?.length === 0 && (
            <Button
              secondary
              title="Open agents"
              onPress={() => go("Agents")}
            />
          )}
          <ErrorBox error={agents.error || mute.error} />
          {agents.isError && (
            <Button
              secondary
              title="Retry agent alerts"
              onPress={() => void agents.refetch()}
            />
          )}
        </Card>
      )}
    </Page>
  );
}
