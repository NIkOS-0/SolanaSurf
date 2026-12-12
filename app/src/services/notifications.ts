import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Linking, Platform } from "react-native";
import { api } from "./runtime";
import { useApp } from "../state/store";
import type { Timeframe } from "../api/types";
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
async function ensureAlertPermission() {
  await Notifications.setNotificationChannelAsync("matches", {
    name: "Pattern matches",
    importance: Notifications.AndroidImportance.HIGH,
  });
  let permission = await Notifications.getPermissionsAsync();
  if (permission.status !== "granted")
    permission = await Notifications.requestPermissionsAsync();
  if (permission.status !== "granted")
    throw new Error(
      "Notification permission was not granted. Enable it in Android Settings.",
    );
}

export async function sendTestNotification() {
  await ensureAlertPermission();
  if ((await androidAlertStatus()) === "Channel blocked")
    throw new Error(
      "Enable Pattern matches in Android settings to see the preview.",
    );
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Solana Surf test",
      body: "This is a preview of a match alert.",
      sound: "default",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1,
      channelId: "matches",
    },
  });
}

export async function registerPush() {
  if (Platform.OS !== "android" || !Device.isDevice)
    throw new Error("Push delivery requires a physical Android phone.");
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (!projectId)
    throw new Error("This build has no push delivery configuration.");
  await ensureAlertPermission();
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const previous = await SecureStore.getItemAsync("surf-push-token");
  if (previous && previous !== token) await api.devices(previous, true);
  await SecureStore.setItemAsync("surf-push-token", token);
  await api.devices(token);
  return token;
}
export async function isPushRegistered() {
  if (Platform.OS !== "android") return false;
  const token = await SecureStore.getItemAsync("surf-push-token");
  return token ? (await api.deviceStatus(token)).registered : false;
}

export async function disablePush() {
  const token = await SecureStore.getItemAsync("surf-push-token");
  if (token) await api.devices(token, true);
  await SecureStore.deleteItemAsync("surf-push-token");
}

export async function androidAlertStatus() {
  if (Platform.OS !== "android") return "Unavailable";
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted)
    return permission.canAskAgain
      ? "Permission required"
      : "Blocked by Android";
  const channel =
    Number(Platform.Version) >= 26
      ? await Notifications.getNotificationChannelAsync("matches")
      : null;
  return channel?.importance === Notifications.AndroidImportance.NONE
    ? "Channel blocked"
    : "Allowed";
}

export async function openAndroidAlertSettings() {
  if (Platform.OS !== "android" || Number(Platform.Version) < 26)
    return Linking.openSettings();
  const extras = [
    { key: "android.provider.extra.APP_PACKAGE", value: "com.solanasurf.app" },
  ];
  const channel = await Notifications.getNotificationChannelAsync("matches");
  if (channel)
    extras.push({
      key: "android.provider.extra.CHANNEL_ID",
      value: channel.id,
    });
  try {
    await Linking.sendIntent(
      channel
        ? "android.settings.CHANNEL_NOTIFICATION_SETTINGS"
        : "android.settings.APP_NOTIFICATION_SETTINGS",
      extras,
    );
  } catch {
    await Linking.openSettings();
  }
}

export function openNotice(data: Record<string, unknown>) {
  if (
    typeof data.pool_address !== "string" ||
    !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(data.pool_address)
  )
    return;
  const tf = ["1m", "5m", "15m", "1h", "4h", "1d"].includes(
    String(data.timeframe),
  )
    ? (data.timeframe as Timeframe)
    : "15m";
  useApp
    .getState()
    .set({ poolAddress: data.pool_address, poolTimeframe: tf, selected: null });
  useApp.getState().go("Token");
  if (typeof data.notification_id === "string")
    void api
      .notification(data.notification_id)
      .then((n) => {
        if (useApp.getState().poolAddress === n.pool_address)
          useApp.getState().set({ selected: n.match, query: n.query });
      })
      .catch(() => {});
}
export function observeNotifications() {
  const seen = new Set<string>();
  const handle = (r: Notifications.NotificationResponse) => {
    const id = r.notification.request.identifier;
    if (seen.has(id)) return;
    seen.add(id);
    openNotice(r.notification.request.content.data ?? {});
    void Notifications.clearLastNotificationResponseAsync();
  };
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  void Notifications.getLastNotificationResponseAsync().then((r) => {
    if (r) handle(r);
  });
  return () => sub.remove();
}
