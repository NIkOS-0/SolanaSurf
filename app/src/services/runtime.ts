import { QueryClient } from "@tanstack/react-query";
import { ApiClient, ApiError } from "../api/client";
import { useAuth } from "../state/store";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60000,
      retry: (n, e) =>
        n < 1 && e instanceof ApiError && (e.status === 0 || e.status >= 500),
      refetchOnWindowFocus: false,
    },
    mutations: { retry: false },
  },
});
export const SESSION_KEY = "surf-session-v1";
export const api = new ApiClient(
  process.env.EXPO_PUBLIC_API_URL ?? "",
  () => {
    const s = useAuth.getState().session;
    return s && Date.parse(s.expires_at) > Date.now() ? s.token : null;
  },
  () => {
    useAuth.getState().setSession(null);
    queryClient.removeQueries({ queryKey: ["private"] });
    if (Platform.OS !== "web") void SecureStore.deleteItemAsync(SESSION_KEY);
  },
);
