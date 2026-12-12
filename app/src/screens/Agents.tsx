import React, { useEffect, useState } from "react";
import { Alert, Text } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, queryClient } from "../services/runtime";
import { useApp, useAuth, usePreferences } from "../state/store";
import type { AgentInput, Query } from "../api/types";
import { validateQuery } from "../domain/relevance";
import { date } from "../domain/format";
import {
  Button,
  Card,
  Disclosure,
  Chip,
  color,
  ErrorBox,
  Input,
  Loading,
  Page,
  Row,
  T,
  Title,
  styles,
} from "../components/ui";
import { QueryPreview } from "../components/QueryPreview";
import { useCatalog } from "./Search";
export function SignInRequired() {
  const app = useApp();
  return (
    <Card>
      <Text style={styles.h2}>Connect your wallet</Text>
      <T muted>Sign in to search pools, save agents and receive alerts.</T>
      <Button title="Connect wallet" onPress={() => app.go("Wallet")} />
    </Card>
  );
}
export function AgentsScreen() {
  const session = useAuth((s) => s.session),
    app = useApp(),
    prefs = usePreferences();
  const list = useQuery({
    queryKey: ["private", session?.pubkey, "agents"],
    queryFn: api.agents,
    enabled: !!session,
    refetchInterval: 30000,
  });
  const mutation = useMutation({
    mutationFn: async ({
      id,
      remove,
      active,
    }: {
      id: string;
      remove?: boolean;
      active?: boolean;
    }) => (remove ? api.deleteAgent(id) : api.patchAgent(id, { active })),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["private", session?.pubkey, "agents"],
      }),
  });
  useEffect(() => {
    if (list.data && session)
      prefs.setPrefs({
        cachedRules: {
          ...usePreferences.getState().cachedRules,
          [session.pubkey]: {
            syncedAt: new Date().toISOString(),
            agents: list.data,
          },
        },
      });
  }, [list.data, session?.pubkey]);
  const cached = session ? prefs.cachedRules[session.pubkey] : undefined;
  const agents = list.data ?? cached?.agents;
  return (
    <Page>
      <Title
        title="Agents"
        sub="Server monitoring keeps running when your app is closed."
      />
      {!session ? (
        <SignInRequired />
      ) : (
        <>
          <ErrorBox error={list.error || mutation.error} />
          {list.isPending && !cached && <Loading />}
          {!list.data && cached && (
            <T muted>
              Offline copy · last synced {date(cached.syncedAt)}. Controls
              require a server refresh.
            </T>
          )}
          <Button
            title="Refresh agents"
            secondary
            onPress={() => void list.refetch()}
          />
          {agents?.length === 0 && (
            <Card>
              <T>
                No agents yet. Create one from any reviewed search or drawn
                pattern.
              </T>
              <Button
                title="Create a search"
                onPress={() => app.go("Search")}
              />
            </Card>
          )}
          {agents?.map((a) => (
            <Card key={a.id}>
              <Row>
                <Text style={styles.h2}>{a.name}</Text>
                <Text
                  style={{
                    color: a.active ? color.mint : color.purple,
                    fontWeight: "600",
                  }}
                >
                  {a.active ? "● Active" : "Ⅱ Paused"}
                </Text>
              </Row>
              <T muted>
                Every {a.interval_min} min · Cooldown {a.cooldown_min} min
              </T>
              <T>
                {a.last_match_count}{" "}
                {a.last_match_count === 1 ? "match" : "matches"} at last check
              </T>
              <T muted>Last check {date(a.last_run_at)}</T>
              <Row>
                <Button
                  title={a.active ? "Pause" : "Activate"}
                  secondary
                  disabled={!list.data || mutation.isPending}
                  onPress={() =>
                    mutation.mutate({ id: a.id, active: !a.active })
                  }
                />
                <Button
                  title="Edit"
                  secondary
                  disabled={!list.data}
                  onPress={() => {
                    app.set({
                      editAgent: a,
                      query: a.query,
                      fromHoldings: false,
                    });
                    app.go("AgentEditor");
                  }}
                />
                <Button
                  title="History"
                  secondary
                  onPress={() => {
                    app.set({ editAgent: a });
                    app.go("Runs");
                  }}
                />
              </Row>
              <Button
                title="Delete agent"
                secondary
                disabled={!list.data || mutation.isPending}
                onPress={() =>
                  Alert.alert("Delete agent?", `Stop and remove “${a.name}”?`, [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete",
                      style: "destructive",
                      onPress: () =>
                        mutation.mutate({ id: a.id, remove: true }),
                    },
                  ])
                }
              />
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
export function AgentEditor() {
  const app = useApp(),
    session = useAuth((s) => s.session),
    editing = app.editAgent;
  const [name, setName] = useState(editing?.name ?? "My pattern monitor"),
    [interval, setInterval] = useState<5 | 15 | 60>(
      editing?.interval_min ?? 15,
    ),
    [cooldown, setCooldown] = useState(String(editing?.cooldown_min ?? 30)),
    [json, setJson] = useState(
      JSON.stringify(editing?.query ?? app.query, null, 2),
    ),
    [error, setError] = useState("");
  const { metrics, patterns } = useCatalog();
  const save = useMutation({
    mutationFn: (input: AgentInput) =>
      editing
        ? api.patchAgent(editing.id, input)
        : api.createAgent(input, app.fromHoldings),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["private", session?.pubkey, "agents"],
      });
      app.go("Agents");
    },
  });
  return (
    <Page>
      <Title
        title={editing ? "Edit agent" : "New agent"}
        sub={
          app.fromHoldings
            ? "Search limited to a snapshot of your current wallet holdings."
            : "Chart timeframe and monitoring interval are independent."
        }
      />
      {!session ? (
        <SignInRequired />
      ) : (
        <>
          <T muted>Agent name</T>
          <Input
            accessibilityLabel="Agent name"
            value={name}
            onChangeText={setName}
            maxLength={80}
          />
          <T muted>Check every</T>
          <Row>
            {([5, 15, 60] as const).map((v) => (
              <Chip
                key={v}
                label={`${v} min`}
                selected={interval === v}
                onPress={() => setInterval(v)}
              />
            ))}
          </Row>
          <T muted>Notification cooldown (minutes)</T>
          <Input
            accessibilityLabel="Notification cooldown"
            keyboardType="number-pad"
            value={cooldown}
            onChangeText={setCooldown}
          />
          <QueryPreview
            json={json}
            templates={patterns.data ?? []}
            metrics={metrics.data ?? []}
          />
          <Disclosure title="Edit query JSON">
            <Input
              accessibilityLabel="Agent query DSL"
              value={json}
              onChangeText={setJson}
              multiline
              autoCapitalize="none"
              style={{ height: 220, fontFamily: "monospace", fontSize: 12 }}
            />
          </Disclosure>
          <ErrorBox
            error={error || save.error || metrics.error || patterns.error}
          />
          <Button
            title={editing ? "Save changes" : "Create agent"}
            busy={save.isPending}
            disabled={!metrics.data || !patterns.data}
            onPress={() => {
              try {
                if (!name.trim()) throw new Error("Name your agent.");
                const c = Number(cooldown);
                if (
                  !cooldown.trim() ||
                  !Number.isInteger(c) ||
                  c < 1 ||
                  c > 10080
                )
                  throw new Error("Cooldown must be 0–10,080 minutes.");
                const q = JSON.parse(json) as Query;
                const errors = validateQuery(
                  q,
                  metrics.data ?? [],
                  patterns.data ?? [],
                );
                if (errors.length) throw new Error(errors.join("\n"));
                setError("");
                save.mutate({
                  name: name.trim(),
                  query: q,
                  interval_min: interval,
                  cooldown_min: c,
                });
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          />
        </>
      )}
    </Page>
  );
}
export function RunsScreen() {
  const app = useApp(),
    session = useAuth((s) => s.session);
  const runs = useQuery({
    queryKey: ["private", session?.pubkey, "runs", app.editAgent?.id],
    queryFn: () => api.runs(app.editAgent!.id),
    enabled: !!session && !!app.editAgent,
    refetchInterval: 30000,
  });
  return (
    <Page>
      <Title eyebrow="RUN HISTORY" title={app.editAgent?.name ?? "Agent"} />
      <ErrorBox error={runs.error} />
      {runs.isPending && <Loading />}
      {runs.data?.length === 0 && (
        <T>No checks yet. The server will run this agent when due.</T>
      )}
      {runs.data?.map((r) => (
        <Card key={r.id}>
          <T>
            {date(r.at)} · {r.status}
          </T>
          <T muted>
            {r.match_count} matches {r.detail ? `· ${r.detail}` : ""}
          </T>
          {r.result && (
            <Button
              title="View this run"
              secondary
              onPress={() => {
                app.set({ result: r.result, query: r.result!.query });
                app.go("Results");
              }}
            />
          )}
        </Card>
      ))}
    </Page>
  );
}
