import React from "react";
import { Text, View } from "react-native";
import type { Condition, Group, Metric, Query, Template } from "../api/types";
import validateSchema from "../domain/core-validator";
import { number, percent } from "../domain/format";
import { Chart } from "./Chart";
import { Card, T, styles } from "./ui";

const operators: Record<Condition["op"], string> = {
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  between: "between",
  crosses_above: "crosses above",
  crosses_below: "crosses below",
  increasing: "increasing",
  decreasing: "decreasing",
};
function describe(group: Group, metrics: Metric[]): string {
  const parts = group.items.map((item) => {
    if ("items" in item) return `(${describe(item, metrics)})`;
    const metric = metrics.find((m) => m.id === item.metric);
    const threshold = item.value == null ? "" : ` ${number(item.value)}`;
    const upper =
      item.op === "between" && item.value2 != null
        ? ` and ${number(item.value2)}`
        : "";
    return `${metric?.label ?? item.metric} ${operators[item.op]}${threshold}${upper}${metric?.unit && threshold ? " " + metric.unit : ""}`;
  });
  return group.op === "NOT"
    ? "Exclude " + parts.join(", ")
    : parts.join(group.op === "AND" ? " and " : " or ");
}

export function QueryPreview({
  json,
  templates,
  metrics,
}: {
  json: string;
  templates: Template[];
  metrics: Metric[];
}) {
  let q: Query;
  try {
    const value: unknown = JSON.parse(json);
    if (!validateSchema(value)) throw new Error();
    q = value as Query;
  } catch {
    return <T muted>Open the JSON editor to finish this query.</T>;
  }
  return (
    <Card>
      {q.patterns?.map((p, i) => {
        const template = templates.find((t) => t.id === p.library_id);
        const points = p.points ?? template?.points;
        return (
          <View key={i} style={{ gap: 8 }}>
            <Text style={styles.h2}>
              {template?.name ??
                (p.source === "drawn"
                  ? "Your sketch"
                  : (p.library_id ?? "Token window"))}
            </Text>
            {template && <T muted>{template.description}</T>}
            {!!points?.length && <Chart series={points} height={85} />}
            <T>
              {[
                p.series,
                p.timeframe && `${p.timeframe} candles`,
                p.min_similarity != null &&
                  `${percent(p.min_similarity)} minimum match`,
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </T>
          </View>
        );
      })}
      {q.filters && (
        <View style={{ gap: 5 }}>
          <Text style={styles.h2}>Metric conditions</Text>
          <T>{describe(q.filters, metrics)}</T>
        </View>
      )}
      {q.limit != null && <T muted>Up to {q.limit} results</T>}
    </Card>
  );
}
