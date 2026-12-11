import React, { useState } from "react";
import { Text } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { api } from "../services/runtime";
import type { Condition } from "../api/types";
import {
  Button,
  Card,
  Chip,
  Disclosure,
  ErrorBox,
  Input,
  Row,
  T,
  styles,
} from "./ui";
export function Filters({
  value,
  onChange,
}: {
  value: Condition[];
  onChange: (v: Condition[]) => void;
}) {
  const catalog = useQuery({
    queryKey: ["metrics"],
    queryFn: ({ signal }) => api.metrics(signal),
    staleTime: 3600000,
  });
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState("");
  function update(index: number, patch: Partial<Condition>) {
    onChange(value.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  }
  return (
    <Disclosure
      title={
        value.length ? `Metric filters · ${value.length}` : "Add metric filters"
      }
    >
      <ErrorBox error={catalog.error} />
      {value.map((c, i) => {
        const m = catalog.data?.find((m) => m.id === c.metric);
        return (
          <Card key={`${c.metric}:${i}`}>
            <T>
              {m?.label ?? c.metric} · {m?.unit}
            </T>
            <Row>
              {(["gte", "lte", "between"] as const).map((op) => (
                <Chip
                  key={op}
                  label={
                    op === "gte"
                      ? "At least"
                      : op === "lte"
                        ? "At most"
                        : "Between"
                  }
                  selected={c.op === op}
                  onPress={() => update(i, { op })}
                />
              ))}
            </Row>
            <Input
              accessibilityLabel={`${c.metric} threshold`}
              keyboardType="decimal-pad"
              placeholder="Threshold"
              defaultValue={c.value == null ? "" : String(c.value)}
              onChangeText={(t) =>
                update(i, { value: t.trim() ? Number(t) : null })
              }
            />
            {c.op === "between" && (
              <Input
                accessibilityLabel="Upper threshold"
                keyboardType="decimal-pad"
                placeholder="Upper bound"
                defaultValue={c.value2 == null ? "" : String(c.value2)}
                onChangeText={(t) =>
                  update(i, { value2: t.trim() ? Number(t) : null })
                }
              />
            )}
            {m?.params.map((p) => (
              <React.Fragment key={p.name}>
                <T muted>{p.name}</T>
                {p.choices ? (
                  <Row>
                    {p.choices.map((choice) => (
                      <Chip
                        key={String(choice)}
                        label={String(choice)}
                        selected={(c.params?.[p.name] ?? p.default) === choice}
                        onPress={() =>
                          update(i, {
                            params: { ...c.params, [p.name]: choice },
                          })
                        }
                      />
                    ))}
                  </Row>
                ) : (
                  <Input
                    accessibilityLabel={p.name}
                    defaultValue={String(c.params?.[p.name] ?? p.default)}
                    onChangeText={(t) =>
                      update(i, {
                        params: {
                          ...c.params,
                          [p.name]: ["int", "float"].includes(p.type)
                            ? Number(t)
                            : t,
                        },
                      })
                    }
                  />
                )}
              </React.Fragment>
            ))}
            <Button
              title="Remove condition"
              secondary
              onPress={() => onChange(value.filter((_, j) => j !== i))}
            />
          </Card>
        );
      })}
      {value.length > 0 && (
        <Button
          title={open ? "Close metrics" : "＋ Add condition"}
          secondary
          onPress={() => setOpen(!open)}
        />
      )}
      {(open || !value.length) && (
        <>
          <Input
            accessibilityLabel="Find a metric"
            placeholder="Find a metric…"
            value={search}
            onChangeText={setSearch}
          />
          {catalog.data
            ?.filter(
              (m) =>
                m.available &&
                `${m.label} ${m.id}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
            )
            .map((m) => (
              <Button
                key={m.id}
                secondary
                title={`${m.label} · ${m.unit}`}
                onPress={() => {
                  onChange([
                    ...value,
                    {
                      metric: m.id,
                      op: "gte",
                      value: null,
                      params: Object.fromEntries(
                        m.params.map((p) => [p.name, p.default]),
                      ),
                    },
                  ]);
                  setOpen(false);
                }}
              />
            ))}
        </>
      )}
    </Disclosure>
  );
}
