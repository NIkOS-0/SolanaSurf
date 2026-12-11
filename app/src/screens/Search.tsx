import React, { useState } from "react";
import {
  ImageBackground,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../services/runtime";
import { useApp, usePreferences } from "../state/store";
import { validateQuery, validateText } from "../domain/relevance";
import { sampleDrawing, type Point } from "../domain/drawing";
import type { Condition, Query, Template, Timeframe } from "../api/types";
import {
  Button,
  Card,
  Chip,
  Disclosure,
  ErrorBox,
  Input,
  Loading,
  Page,
  Row,
  T,
  Title,
  color,
  styles,
} from "../components/ui";
import { QueryPreview } from "../components/QueryPreview";
import { Chart } from "../components/Chart";
import { DrawingCanvas } from "../components/DrawingCanvas";
import { Filters } from "../components/Filters";
import { stale } from "../domain/format";
export function useCatalog() {
  const metrics = useQuery({
    queryKey: ["metrics"],
    queryFn: ({ signal }) => api.metrics(signal),
    staleTime: 3600000,
  });
  const patterns = useQuery({
    queryKey: ["patterns"],
    queryFn: ({ signal }) => api.patterns(signal),
    staleTime: 3600000,
  });
  return { metrics, patterns };
}
export function SearchScreen() {
  const [text, setText] = useState(""),
    [error, setError] = useState("");
  const [conditions, setConditions] = useState<Condition[]>([]);
  const app = useApp();
  const health = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => api.health(signal),
    refetchInterval: 60000,
  });
  const compile = useMutation({ mutationFn: () => api.compile(text) });
  const catalog = useCatalog();
  return (
    <Page>
      <View style={{ gap: 5 }}>
        <Title title="Explore" />
        <T muted>
          {health.data
            ? `${health.data.universe_size} pools · ${stale(health.data.universe_as_of) ? "Older snapshot" : "Latest snapshot"} · CoinGecko`
            : health.error
              ? "Market snapshot unavailable"
              : "Connecting to Scope Core…"}
        </T>
      </View>
      <ErrorBox error={health.error} />
      {health.error && (
        <Button
          title="Retry connection"
          secondary
          onPress={() => void health.refetch()}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open drawing canvas"
        onPress={() => app.go("Draw")}
        style={({ pressed }) => [layout.cover, { opacity: pressed ? 0.86 : 1 }]}
      >
        <ImageBackground
          source={require("../../assets/surf-wave.jpg")}
          resizeMode="cover"
          style={layout.coverContent}
        >
          <Text style={layout.coverTitle}>Pattern studio</Text>
          <View style={layout.coverAction}>
            <Ionicons name="pencil-outline" size={15} color="#09251D" />
            <Text style={layout.coverButtonText}>Draw a pattern</Text>
            <Ionicons name="arrow-forward" size={15} color="#09251D" />
          </View>
        </ImageBackground>
      </Pressable>

      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={styles.h2}>
          Describe a search
        </Text>
        <View style={layout.searchBox}>
          <Ionicons name="search-outline" size={19} color={color.muted} />
          <Input
            accessibilityLabel="Describe token behavior"
            placeholder="E.g. rising volume, high liquidity"
            multiline
            value={text}
            maxLength={1000}
            style={layout.searchInput}
            onChangeText={(t) => {
              setText(t);
              setError("");
              compile.reset();
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Compile search"
            disabled={compile.isPending}
            onPress={() => {
              const errors = validateText(text);
              setError(errors.join("\n"));
              if (!errors.length) {
                Keyboard.dismiss();
                compile.mutate();
              }
            }}
            style={({ pressed }) => [
              layout.send,
              { opacity: pressed || compile.isPending ? 0.55 : 1 },
            ]}
          >
            {compile.isPending ? (
              <Ionicons name="hourglass-outline" size={19} color={color.bg} />
            ) : (
              <Ionicons name="arrow-up" size={20} color={color.bg} />
            )}
          </Pressable>
        </View>
        <ErrorBox error={error || compile.error} />
        <Filters value={conditions} onChange={setConditions} />
        {conditions.length > 0 && (
          <Button
            title="Review metric search"
            onPress={() => {
              app.set({
                query: {
                  mode: "analytics",
                  filters: { op: "AND", items: conditions },
                  limit: 20,
                },
              });
              app.go("Review");
            }}
          />
        )}
      </View>
      {compile.data && (
        <Card>
          <Text style={styles.h2}>Core’s interpretation</Text>
          {compile.data.assumptions.map((a, i) => (
            <T key={i}>{a}</T>
          ))}
          {compile.data.unresolved.map((a, i) => (
            <T key={i}>Not included: {a}</T>
          ))}
          <ErrorBox error={compile.data.errors.join("\n")} />
          <T muted>Model: {compile.data.model}</T>
          <Button
            title="Review conditions"
            disabled={!compile.data.query}
            onPress={() => {
              const q = compile.data!.query!;
              app.set({
                query: conditions.length
                  ? {
                      ...q,
                      mode: q.patterns?.length ? "hybrid" : "analytics",
                      filters: {
                        op: "AND",
                        items: [
                          ...(q.filters ? [q.filters] : []),
                          ...conditions,
                        ],
                      },
                    }
                  : q,
              });
              app.go("Review");
            }}
          />
        </Card>
      )}
      <View style={layout.section}>
        <Text accessibilityRole="header" style={styles.h2}>
          Pattern library
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => app.go("Patterns")}
          style={layout.link}
        >
          <Text style={layout.linkText}>View all</Text>
          <Ionicons name="arrow-forward" color={color.mint} size={16} />
        </Pressable>
      </View>
      {catalog.patterns.isPending && <Loading />}
      <ErrorBox error={catalog.patterns.error} />
      <PatternGrid patterns={catalog.patterns.data?.slice(0, 4) ?? []} />
    </Page>
  );
}
function PatternGrid({ patterns }: { patterns: Template[] }) {
  const app = useApp(),
    similarity = usePreferences((s) => s.similarity);
  return (
    <View style={layout.grid}>
      {patterns.map((p, index) => {
        const tint = index % 2 === 0 ? color.mint : color.purple;
        return (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`Use ${p.name} pattern`}
            onPress={() => {
              app.set({
                query: {
                  mode: "pattern",
                  patterns: [
                    {
                      source: "library",
                      library_id: p.id,
                      series: p.default_series,
                      timeframe: p.default_timeframe,
                      min_similarity: similarity / 100,
                    },
                  ],
                  limit: 20,
                },
              });
              app.go("Review");
            }}
            style={({ pressed }) => [
              layout.tile,
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <View style={layout.tileMeta}>
              <Text style={layout.meta}>
                {p.default_timeframe} · {p.default_series}
              </Text>
              <Ionicons name="arrow-forward" size={15} color={color.muted} />
            </View>
            <Chart series={p.points} height={45} compact tint={tint} />
            <Text style={layout.tileName}>{p.name}</Text>
            {p.status === "beta" && (
              <Text style={{ color: color.purple, fontSize: 11 }}>Beta</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
export function PatternsScreen() {
  const { patterns } = useCatalog();
  return (
    <Page>
      <Title
        title="Pattern library"
        sub="Choose a shape to review its search settings."
      />
      {patterns.isPending && <Loading />}
      <ErrorBox error={patterns.error} />
      {patterns.error && (
        <Button
          title="Reload library"
          secondary
          onPress={() => void patterns.refetch()}
        />
      )}
      <PatternGrid patterns={patterns.data ?? []} />
      {!patterns.isPending && !patterns.error && !patterns.data?.length && (
        <T muted>No patterns in the catalog yet.</T>
      )}
    </Page>
  );
}
const layout = StyleSheet.create({
  cover: {
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#12362E",
    borderWidth: 1,
    borderColor: "#345449",
  },
  coverContent: {
    minHeight: 174,
    padding: 19,
    justifyContent: "flex-end",
    alignItems: "flex-start",
    gap: 12,
  },
  coverTitle: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -1.4,
    textShadowColor: "#0C211D",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  coverAction: {
    backgroundColor: "#BCF7DC",
    minHeight: 44,
    borderRadius: 24,
    paddingHorizontal: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  coverButtonText: { color: "#09251D", fontSize: 14, fontWeight: "700" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingLeft: 14,
    paddingRight: 5,
    minHeight: 54,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.panel,
    borderRadius: 18,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    paddingVertical: 10,
    minHeight: 44,
    maxHeight: 110,
    fontSize: 15,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.mint,
  },
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: -10,
  },
  link: { flexDirection: "row", minHeight: 44, alignItems: "center", gap: 5 },
  linkText: { fontSize: 13, fontWeight: "600", color: color.mint },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  tile: {
    width: "48.4%",
    backgroundColor: color.panel,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 17,
    padding: 14,
    gap: 9,
  },
  tileMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 3,
  },
  meta: { color: color.muted, fontSize: 12, fontWeight: "500", flexShrink: 1 },
  tileName: {
    fontSize: 16,
    letterSpacing: -0.35,
    fontWeight: "700",
    color: color.text,
  },
});
function PatternControls({
  draft,
  onChange,
}: {
  draft: string;
  onChange: (text: string) => void;
}) {
  const prefs = usePreferences();
  return (
    <>
      <T muted>Chart timeframe</T>
      <Row>
        {(["1m", "5m", "15m", "1h", "4h", "1d"] as Timeframe[]).map((tf) => (
          <Chip
            key={tf}
            label={tf}
            selected={prefs.timeframe === tf}
            onPress={() => prefs.setPrefs({ timeframe: tf })}
          />
        ))}
      </Row>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <T muted>Minimum match (%)</T>
        <Input
          style={{
            minWidth: 74,
            textAlign: "center",
            fontVariant: ["tabular-nums"],
          }}
          accessibilityLabel="Minimum similarity percent"
          keyboardType="decimal-pad"
          value={draft}
          onChangeText={onChange}
        />
      </View>
    </>
  );
}
export function DrawScreen() {
  const [points, setPoints] = useState<Point[]>([]),
    [conditions, setConditions] = useState<Condition[]>([]),
    [error, setError] = useState("");
  const app = useApp(),
    prefs = usePreferences();
  const catalog = useCatalog();
  const [similarity, setSimilarity] = useState(
    String(Number.isFinite(prefs.similarity) ? prefs.similarity : 85),
  );
  function review() {
    try {
      const threshold = Number(similarity);
      if (
        !similarity.trim() ||
        !Number.isFinite(threshold) ||
        threshold < 0 ||
        threshold > 100
      )
        throw new Error("Enter a similarity from 0 to 100%.");
      const q: Query = {
        mode: conditions.length ? "hybrid" : "pattern",
        patterns: [
          {
            source: "drawn",
            points: sampleDrawing(points),
            series: "price",
            timeframe: prefs.timeframe,
            window_bars: 64,
            algorithm: "dtw",
            min_similarity: threshold / 100,
          },
        ],
        ...(conditions.length
          ? { filters: { op: "AND", items: conditions } as const }
          : {}),
        limit: 20,
      };
      const errs = validateQuery(
        q,
        catalog.metrics.data ?? [],
        catalog.patterns.data ?? [],
      );
      if (errs.length) throw new Error(errs.join("\n"));
      prefs.setPrefs({ similarity: threshold });
      app.set({ query: q });
      app.go("Review");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Page>
      <Title
        title="Draw a pattern"
        sub="Sketch the price movement from left to right."
      />
      <Card>
        <DrawingCanvas onChange={setPoints} />
        <PatternControls draft={similarity} onChange={setSimilarity} />
      </Card>
      <Filters value={conditions} onChange={setConditions} />
      <ErrorBox error={error} />
      <Button title="Review pattern →" onPress={review} />
    </Page>
  );
}
export function ReviewScreen() {
  const app = useApp(),
    [json, setJson] = useState(JSON.stringify(app.query, null, 2)),
    [error, setError] = useState("");
  const { metrics, patterns } = useCatalog();
  const search = useMutation({
    mutationFn: (q: Query) => api.execute(q),
    onSuccess: (r) => {
      app.set({ result: r, query: r.query });
      app.go("Results");
    },
  });
  function parse() {
    const q: unknown = JSON.parse(json);
    const errors = validateQuery(q, metrics.data ?? [], patterns.data ?? []);
    if (errors.length) throw new Error(errors.join("\n"));
    return q as Query;
  }
  function submit(agent: boolean) {
    try {
      const q = parse();
      setError("");
      app.set({ query: q, editAgent: null, fromHoldings: false });
      if (agent) app.go("AgentEditor");
      else search.mutate(q);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Page>
      <Title title="Review search" />
      {app.query?.patterns?.some((p) =>
        patterns.data?.some(
          (t) => t.id === p.library_id && t.status === "beta",
        ),
      ) && <T muted>Beta pattern selected: review matches carefully.</T>}
      <QueryPreview
        json={json}
        templates={patterns.data ?? []}
        metrics={metrics.data ?? []}
      />
      <Disclosure title="Edit query JSON">
        <Input
          multiline
          accessibilityLabel="Query DSL"
          value={json}
          onChangeText={setJson}
          autoCapitalize="none"
          autoCorrect={false}
          style={{
            height: 220,
            fontFamily: "monospace",
            fontSize: 12,
            textAlignVertical: "top",
          }}
        />
      </Disclosure>
      <ErrorBox
        error={error || search.error || metrics.error || patterns.error}
      />
      <Button
        title="Find matching tokens →"
        busy={search.isPending}
        disabled={!metrics.data || !patterns.data}
        onPress={() => submit(false)}
      />
      <Button
        title="Create monitoring agent"
        secondary
        disabled={!metrics.data || !patterns.data || search.isPending}
        onPress={() => submit(true)}
      />
    </Page>
  );
}
