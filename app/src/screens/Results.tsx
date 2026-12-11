import React, { useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { api } from "../services/runtime";
import { useApp } from "../state/store";
import type { Match, Timeframe } from "../api/types";
import { Chart } from "../components/Chart";
import {
  Button,
  Card,
  Chip,
  ErrorBox,
  Loading,
  Page,
  Row,
  Stat,
  T,
  Title,
  color,
  styles,
} from "../components/ui";
import { date, number, percent, stale, usd } from "../domain/format";
export function MatchCard({ match: m, asOf }: { match: Match; asOf: string }) {
  const app = useApp();
  return (
    <Card>
      <Row>
        <View style={{ flex: 1 }}>
          <Text style={styles.h2}>{m.symbol}</Text>
          <T muted>
            {m.name} · {m.dex}
          </T>
        </View>
        <Text style={{ color: color.mint, fontSize: 22, fontWeight: "600" }}>
          {percent(m.pattern_similarity)}
        </Text>
      </Row>
      <Row>
        <Stat label="Price" value={usd(m.key_metrics.price_usd)} />
        <Stat label="Liquidity" value={usd(m.key_metrics.liquidity_usd)} />
        <Stat label="Market cap" value={usd(m.key_metrics.market_cap_usd)} />
        <Stat label="24h volume" value={usd(m.key_metrics.volume_usd_h24)} />
      </Row>
      <T muted>
        Score {percent(m.final_score)} · Coverage {percent(m.data_coverage)} ·{" "}
        {m.status.replaceAll("_", " ")}
      </T>
      <T muted>Snapshot {date(asOf)}</T>
      <Button
        title="Explore match →"
        secondary
        onPress={() => {
          app.set({
            selected: m,
            poolAddress: m.pool_address,
            poolTimeframe: m.patterns[0]?.timeframe ?? "15m",
          });
          app.go("Token");
        }}
      />
    </Card>
  );
}
export function ResultsScreen() {
  const app = useApp(),
    r = app.result;
  if (!r)
    return (
      <Page>
        <T>No search yet.</T>
        <Button title="Start searching" onPress={() => app.go("Search")} />
      </Page>
    );
  return (
    <FlatList
      data={r.matches}
      keyExtractor={(m) => m.pool_address}
      contentContainerStyle={styles.page}
      ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
      ListHeaderComponent={
        <View style={{ gap: 18, marginBottom: 18 }}>
          <Title
            eyebrow="SEARCH RESULTS"
            title={`${r.matches.length} matches.`}
            sub="Similarity measures shape agreement, not the chance of a price increase."
          />
          {stale(r.universe_as_of) && (
            <ErrorBox error="This market snapshot is stale." />
          )}
          <T muted>
            {date(r.universe_as_of)} · {r.calls_used} API calls · Core{" "}
            {r.core_version}
          </T>
          {r.not_evaluated_budget > 0 && (
            <T>
              {r.not_evaluated_budget} pools were not evaluated because of the
              API budget.
            </T>
          )}
          {r.warnings.map((w, i) => (
            <T key={i}>{w}</T>
          ))}
          <Card>
            <T muted>
              {r.stages.map((s) => `${s.name}: ${s.count}`).join(" → ")}
            </T>
          </Card>
          <Button
            title="Monitor this search"
            onPress={() => {
              app.set({ query: r.query, editAgent: null, fromHoldings: false });
              app.go("AgentEditor");
            }}
          />
        </View>
      }
      ListEmptyComponent={
        <Card>
          <T>
            No pools matched these conditions. Try a different timeframe or less
            restrictive filters.
          </T>
        </Card>
      }
      renderItem={({ item }) => (
        <MatchCard match={item} asOf={r.universe_as_of} />
      )}
      ListFooterComponent={
        <View style={{ gap: 12, marginTop: 18 }}>
          {r.exclusions_sample.length > 0 && (
            <Card>
              <Text style={styles.h2}>Why other pools were excluded</Text>
              {r.exclusions_sample.map((e, i) => (
                <T muted key={i}>
                  {e.symbol}: {e.reason}
                </T>
              ))}
            </Card>
          )}
          <T muted>Data: {r.data_sources.join(", ")} · CoinGecko</T>
        </View>
      }
    />
  );
}
export function TokenScreen() {
  const app = useApp();
  const [tf, setTf] = useState<Timeframe>(app.poolTimeframe);
  const m = app.selected;
  const pool = useQuery({
    queryKey: ["pool", app.poolAddress, tf],
    queryFn: ({ signal }) => api.pool(app.poolAddress!, tf, signal),
    enabled: !!app.poolAddress,
  });
  const s = pool.data?.snapshot,
    o = pool.data?.ohlcv;
  const first = m?.patterns[0];
  const start = o?.ts[0],
    end = o?.ts.at(-1);
  const highlight =
    first?.matched_start_ts != null &&
    first.matched_end_ts != null &&
    start != null &&
    end != null &&
    end > start
      ? ([
          Math.max(0, (first.matched_start_ts - start) / (end - start)),
          Math.min(1, (first.matched_end_ts - start) / (end - start)),
        ] as [number, number])
      : undefined;
  return (
    <Page>
      <Title
        eyebrow={s?.dex ?? m?.dex ?? "TOKEN DETAILS"}
        title={s?.symbol ?? m?.symbol ?? "Pool"}
        sub={s?.name ?? m?.name}
      />
      <Text selectable style={styles.muted}>
        {app.poolAddress}
      </Text>
      <Row>
        {(["1m", "5m", "15m", "1h", "4h", "1d"] as Timeframe[]).map((t) => (
          <Chip
            key={t}
            label={t}
            selected={tf === t}
            onPress={() => setTf(t)}
          />
        ))}
      </Row>
      {pool.isPending && <Loading />}
      <ErrorBox error={pool.error} />
      {pool.error && (
        <Button
          title="Retry chart"
          secondary
          onPress={() => void pool.refetch()}
        />
      )}
      <Card>
        <Text style={styles.h2}>Price history</Text>
        <Chart series={o?.close ?? []} highlight={highlight} />
        <T muted>
          Highlighted region: matched window, when visible in this timeframe.
        </T>
        <Row>
          <Stat label="Price" value={usd(s?.price_usd)} />
          <Stat label="Liquidity" value={usd(s?.liquidity_usd)} />
          <Stat label="Market cap" value={usd(s?.market_cap_usd)} />
          <Stat label="24h volume" value={usd(s?.volume_usd.h24)} />
        </Row>
        <T muted>
          Snapshot {date(s?.as_of)}
          {s && stale(s.as_of) ? " · Stale" : ""}
        </T>
      </Card>
      {m?.patterns.map((p, i) => (
        <Card key={i}>
          <Text style={styles.h2}>Shape match · {percent(p.similarity)}</Text>
          <Chart series={p.matched_series} overlay={p.query_series} />
          <T muted>
            Mint: matched series · Purple: query series. Both normalized by
            Core.
          </T>
          <T muted>
            {p.matched_start_ts
              ? date(new Date(p.matched_start_ts * 1000).toISOString())
              : "N/A"}{" "}
            →{" "}
            {p.matched_end_ts
              ? date(new Date(p.matched_end_ts * 1000).toISOString())
              : "N/A"}
          </T>
          {p.note && <T>{p.note}</T>}
          {p.structure.map((c, j) => (
            <T muted key={j}>
              {c.ok ? "✓" : "×"} {c.name}: {number(c.value)} · {c.threshold}
            </T>
          ))}
        </Card>
      ))}
      {m && (
        <Card>
          <Text style={styles.h2}>Evidence behind the match</Text>
          <T>
            Score {percent(m.final_score)} · Coverage {percent(m.data_coverage)}
          </T>
          {m.conditions.map((c, i) => (
            <View key={i} style={{ gap: 3 }}>
              <T>
                {c.status === "pass" ? "✓" : c.status === "unknown" ? "?" : "×"}{" "}
                {c.metric}: {number(c.actual)} {c.unit}
              </T>
              <T muted>
                Requested {c.op} {number(c.value)}
                {c.value2 != null ? ` to ${number(c.value2)}` : ""} ·{" "}
                {c.required ? "Required" : "Soft"}
              </T>
              <T muted>
                {c.source} · {date(c.as_of)}
                {c.note ? ` · ${c.note}` : ""}
              </T>
            </View>
          ))}
        </Card>
      )}
      {app.query && m && (
        <Button
          title="Monitor this token"
          onPress={() => {
            app.set({
              query: {
                ...app.query!,
                universe_filter: { pool_addresses: [m.pool_address] },
              },
              editAgent: null,
              fromHoldings: false,
            });
            app.go("AgentEditor");
          }}
        />
      )}
      <T muted>
        Market data by CoinGecko via Scope Core. Missing values are N/A; market
        cap is never replaced with FDV.
      </T>
    </Page>
  );
}
