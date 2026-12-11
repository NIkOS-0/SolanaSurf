import React, { useState } from "react";
import { Text, View } from "react-native";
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
      <Title
        eyebrow="SOLANA SURF"
        title={"Find the next\npattern."}
        sub="Search the current Solana pool snapshot."
      />
      <Row>
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor:
              health.data?.status === "ok" ? color.mint : color.purple,
          }}
        />
        <T muted>
          {health.data
            ? `${health.data.universe_size} pools in the Core snapshot · ${health.data.status}`
            : "Connecting to Scope Core…"}
        </T>
      </Row>
      <ErrorBox error={health.error} />
      {health.error && (
        <Button
          title="Retry connection"
          secondary
          onPress={() => void health.refetch()}
        />
      )}
      {health.data && stale(health.data.universe_as_of) && (
        <T muted>
          Market snapshot is stale. Results may not reflect the current market.
        </T>
      )}
      <Card>
        <Text style={styles.h2}>What are you looking for?</Text>
        <Input
          multiline
          accessibilityLabel="Describe token behavior"
          placeholder="Tokens with rising volume and liquidity above $50,000…"
          value={text}
          onChangeText={(t) => {
            setText(t);
            compile.reset();
          }}
          maxLength={1000}
          style={{ minHeight: 130, textAlignVertical: "top" }}
        />
        <Button
          title="Compile search →"
          busy={compile.isPending}
          onPress={() => {
            const errors = validateText(text);
            setError(errors.join("\n"));
            if (!errors.length) compile.mutate();
          }}
        />
        <ErrorBox error={error || compile.error} />
      </Card>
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
      <Card>
        <Text style={styles.label}>SEARCH BY SHAPE</Text>
        <Text style={styles.h2}>Draw a price pattern</Text>
        <T muted>Sketch a trend and find pools with similar behavior.</T>
        <Button
          secondary
          title="Open drawing canvas ↗"
          onPress={() => app.go("Draw")}
        />
      </Card>
      <Row>
        <Text style={styles.h2}>Pattern library</Text>
        <Button title="View all" secondary onPress={() => app.go("Patterns")} />
      </Row>
      {catalog.patterns.data?.slice(0, 3).map((p) => (
        <PatternCard key={p.id} pattern={p} />
      ))}
      <T muted>
        Market data by CoinGecko via Scope Core. Searches cover the available
        pool snapshot, not every Solana token.
      </T>
    </Page>
  );
}
function PatternCard({ pattern: p }: { pattern: Template }) {
  const app = useApp(),
    prefs = usePreferences();
  return (
    <Card>
      <Row>
        <Text style={styles.h2}>{p.name}</Text>
        <Text
          style={{
            color: p.status === "beta" ? color.purple : color.mint,
            fontSize: 11,
          }}
        >
          {p.status.toUpperCase()}
        </Text>
      </Row>
      <Chart series={p.points} height={80} />
      <T muted>{p.description}</T>
      {p.status === "beta" && (
        <T muted>Beta: complex shapes may produce false matches.</T>
      )}
      <Button
        title="Use pattern →"
        secondary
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
                  min_similarity: prefs.similarity / 100,
                },
              ],
              limit: 20,
            },
          });
          app.go("Review");
        }}
      />
    </Card>
  );
}
export function PatternsScreen() {
  const { patterns } = useCatalog();
  return (
    <Page>
      <Title
        eyebrow="PATTERN LIBRARY"
        title="A shape for every idea."
        sub="Templates and status loaded directly from Scope Core."
      />
      {patterns.isPending && <Loading />}
      <ErrorBox error={patterns.error} />
      {patterns.error && (
        <Button
          title="Reload library"
          onPress={() => void patterns.refetch()}
        />
      )}{" "}
      {patterns.data?.map((p) => (
        <PatternCard key={p.id} pattern={p} />
      ))}
    </Page>
  );
}
export function PatternControls() {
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
      <T muted>Minimum shape similarity (%)</T>
      <Input
        accessibilityLabel="Minimum similarity percent"
        keyboardType="decimal-pad"
        value={String(prefs.similarity)}
        onChangeText={(s) =>
          prefs.setPrefs({ similarity: s.trim() ? Number(s) : NaN })
        }
      />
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
  function review() {
    try {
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
            min_similarity: prefs.similarity / 100,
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
      app.set({ query: q });
      app.go("Review");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Page>
      <Title
        eyebrow="DRAW A PATTERN"
        title="Follow your intuition."
        sub="Draw from left to right. Core compares the shape, not the price level."
      />
      <Card>
        <DrawingCanvas onChange={setPoints} />
        <PatternControls />
      </Card>
      <Filters value={conditions} onChange={setConditions} />
      <ErrorBox error={error} />
      <Button title="Review pattern →" onPress={review} />
      <T muted>
        64 samples · Matching runs on Core · Similarity is not a forecast.
      </T>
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
      <Title
        eyebrow="REVIEW SEARCH"
        title="Make it your own."
        sub="Check Core’s conditions before searching. You can edit the DSL below."
      />
      {app.query?.patterns?.some((p) =>
        patterns.data?.some(
          (t) => t.id === p.library_id && t.status === "beta",
        ),
      ) && <T muted>Beta pattern selected: review matches carefully.</T>}
      <Input
        multiline
        accessibilityLabel="Query DSL"
        value={json}
        onChangeText={setJson}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          minHeight: 300,
          fontFamily: "monospace",
          fontSize: 12,
          textAlignVertical: "top",
        }}
      />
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
