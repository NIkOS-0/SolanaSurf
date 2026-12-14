import React, { useEffect } from "react";
import {
  BackHandler,
  Platform,
  Pressable,
  StatusBar,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { QueryClientProvider, focusManager } from "@tanstack/react-query";
import { AppState } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { queryClient } from "./src/services/runtime";
import { restoreSession } from "./src/services/wallet";
import { observeNotifications } from "./src/services/notifications";
import { useApp, useAuth, type Page } from "./src/state/store";
import {
  SearchScreen,
  DrawScreen,
  PatternsScreen,
  ReviewScreen,
} from "./src/screens/Search";
import { ResultsScreen, TokenScreen } from "./src/screens/Results";
import {
  AgentsScreen,
  AgentEditor,
  RunsScreen,
  SignInRequired,
} from "./src/screens/Agents";
import { NotificationSettings } from "./src/screens/NotificationSettings";
import { WalletScreen, NotificationsScreen } from "./src/screens/Wallet";
import {
  Button,
  color,
  Loading,
  Page as Content,
  styles,
} from "./src/components/ui";
class ErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: color.bg,
          padding: 24,
          justifyContent: "center",
          gap: 20,
        }}
      >
        <Text style={styles.h2}>Something went wrong.</Text>
        <Button
          title="Return to Search"
          onPress={() => {
            useApp.getState().set({ page: "Search", history: [] });
            this.setState({ failed: false });
          }}
        />
      </SafeAreaView>
    ) : (
      this.props.children
    );
  }
}
const screens: Record<Page, React.ComponentType> = {
  Search: SearchScreen,
  Draw: DrawScreen,
  Patterns: PatternsScreen,
  Review: ReviewScreen,
  Results: ResultsScreen,
  Token: TokenScreen,
  Agents: AgentsScreen,
  AgentEditor,
  Runs: RunsScreen,
  Wallet: WalletScreen,
  Notifications: NotificationsScreen,
  NotificationSettings,
};
const tabs = [
  ["Search", "search-outline"],
  ["Patterns", "analytics-outline"],
  ["Agents", "pulse-outline"],
  ["Wallet", "person-circle-outline"],
] as const;
function Shell() {
  const app = useApp();
  const { ready, session } = useAuth();
  const Screen = screens[app.page];
  const needsLogin =
    !session &&
    [
      "Search",
      "Draw",
      "Patterns",
      "Review",
      "Results",
      "Token",
      "AgentEditor",
    ].includes(app.page);
  const activeTab =
    tabs.find(([page]) => page === app.page)?.[0] ??
    [...app.history]
      .reverse()
      .find((previous) => tabs.some(([page]) => page === previous)) ??
    "Search";
  useEffect(() => {
    let mounted = true;
    let unsubscribe = () => {};
    void restoreSession().then(() => {
      if (mounted && Platform.OS === "android")
        unsubscribe = observeNotifications();
    });
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (useApp.getState().history.length) {
        useApp.getState().back();
        return true;
      }
      return false;
    });
    const state = AppState.addEventListener("change", (s) =>
      focusManager.setFocused(s === "active"),
    );
    return () => {
      mounted = false;
      unsubscribe();
      back.remove();
      state.remove();
    };
  }, []);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }}>
      <StatusBar barStyle="light-content" />
      <View
        style={{
          paddingHorizontal: 22,
          paddingVertical: 6,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottomWidth: 0,
          borderColor: color.border,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            app.history.length ? "Go back" : "Solana Surf home"
          }
          onPress={() => (app.history.length ? app.back() : app.go("Search"))}
          style={{
            flexDirection: "row",
            gap: 10,
            alignItems: "center",
            minHeight: 44,
          }}
        >
          <Ionicons
            name={app.history.length ? "arrow-back" : "pulse"}
            color={color.mint}
            size={27}
          />
          <Text
            style={{
              color: color.text,
              fontSize: 25,
              letterSpacing: -1.6,
              fontStyle: "italic",
              fontWeight: "900",
            }}
          >
            Surf
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={() => app.go("Notifications")}
          style={{
            padding: 11,
            borderRadius: 24,
            backgroundColor: color.panel,
          }}
        >
          <Ionicons name="notifications-outline" color={color.text} size={22} />
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        {!ready ? (
          <Loading />
        ) : needsLogin ? (
          <Content>
            <SignInRequired />
          </Content>
        ) : (
          <Screen key={app.page === "Token" ? app.poolAddress : app.page} />
        )}
      </View>
      <View
        style={{
          flexDirection: "row",
          borderTopWidth: 1,
          borderColor: color.border,
          paddingTop: 5,
          paddingBottom: 3,
        }}
      >
        {tabs.map(([page, icon]) => (
          <Pressable
            key={page}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === page }}
            onPress={() => app.set({ page, history: [] })}
            style={{
              flex: 1,
              alignItems: "center",
              gap: 5,
              paddingVertical: 5,
            }}
          >
            <View
              style={{
                borderRadius: 16,
                paddingHorizontal: 15,
                paddingVertical: 3,
                backgroundColor: activeTab === page ? "#203830" : "transparent",
              }}
            >
              <Ionicons
                name={icon}
                size={21}
                color={activeTab === page ? color.mint : color.muted}
              />
            </View>
            <Text
              style={{
                color: activeTab === page ? color.mint : color.muted,
                fontSize: 11,
              }}
            >
              {page === "Wallet" ? "Account" : page}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <Shell />
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
