import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type {
  Agent,
  Match,
  Query,
  SearchResult,
  Session,
  Timeframe,
} from "../api/types";
export type Page =
  | "Search"
  | "Draw"
  | "Patterns"
  | "Results"
  | "Token"
  | "Agents"
  | "Wallet"
  | "NotificationSettings"
  | "Notifications"
  | "Review"
  | "AgentEditor"
  | "Runs";
type State = {
  page: Page;
  history: Page[];
  query: Query | null;
  result: SearchResult | null;
  selected: Match | null;
  poolAddress: string | null;
  poolTimeframe: Timeframe;
  editAgent: Agent | null;
  fromHoldings: boolean;
  go: (page: Page) => void;
  back: () => void;
  set: (s: Partial<State>) => void;
};
export const useApp = create<State>((set, get) => ({
  page: "Search",
  history: [],
  query: null,
  result: null,
  selected: null,
  poolAddress: null,
  poolTimeframe: "15m",
  editAgent: null,
  fromHoldings: false,
  go: (page) =>
    set({ page, history: [...get().history, get().page].slice(-30) }),
  back: () =>
    set({
      page: get().history.at(-1) ?? "Search",
      history: get().history.slice(0, -1),
    }),
  set: (s) => set(s),
}));
export const useAuth = create<{
  session: Session | null;
  ready: boolean;
  setSession: (s: Session | null) => void;
  setReady: () => void;
}>((set) => ({
  session: null,
  ready: false,
  setSession: (session) => set({ session }),
  setReady: () => set({ ready: true }),
}));
type Preferences = {
  timeframe: Timeframe;
  similarity: number;
  cachedRules: Record<string, { syncedAt: string; agents: Agent[] }>;
  setPrefs: (s: Partial<Preferences>) => void;
};
export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      timeframe: "15m",
      similarity: 85,
      cachedRules: {},
      setPrefs: (s) => set(s),
    }),
    {
      name: "surf-preferences-v1",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        timeframe: s.timeframe,
        similarity: s.similarity,
        cachedRules: s.cachedRules,
      }),
    },
  ),
);
