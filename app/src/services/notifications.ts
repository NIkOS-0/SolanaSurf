import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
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
export async function registerPush() {
  if (Platform.OS !== "android" || !Device.isDevice)
    throw new Error("Enable alerts on a physical Android device.");
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (!projectId)
    throw new Error(
      "Configure your EAS project ID and Firebase credentials to enable alerts.",
    );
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
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await api.devices(token);
  await SecureStore.setItemAsync("surf-push-token", token);
  return token;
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
