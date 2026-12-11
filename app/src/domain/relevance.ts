import validateSchema from "./core-validator";
import type { Condition, Group, Metric, Query, Template } from "../api/types";
export function validateText(text: string): string[] {
  return text.trim().length < 3 || text.trim().length > 1000
    ? ["Describe your search in 3–1,000 characters."]
    : [];
}
export function validateQuery(
  value: unknown,
  metrics: Metric[],
  templates: Template[],
): string[] {
  if (!validateSchema(value))
    return (validateSchema.errors ?? [])
      .slice(0, 5)
      .map((e) => `${e.instancePath || "Query"} ${e.message}`);
  const q = value as Query,
    errors: string[] = [];
  const finite = (v: unknown): boolean =>
    typeof v === "number"
      ? Number.isFinite(v)
      : Array.isArray(v)
        ? v.every(finite)
        : v !== null && typeof v === "object"
          ? Object.values(v).every(finite)
          : true;
  if (!finite(q)) errors.push("All numbers must be finite.");
  if (q.mode === "analytics" && (!q.filters || q.patterns?.length))
    errors.push("Analytics requires filters only.");
  if (q.mode === "pattern" && !q.patterns?.length)
    errors.push("Choose or draw a pattern.");
  if (q.mode === "hybrid" && (!q.filters || !q.patterns?.length))
    errors.push("Hybrid requires conditions and a pattern.");
  function condition(c: Condition) {
    const m = metrics.find((m) => m.id === c.metric);
    if (!m?.available) {
      errors.push(`Metric unavailable: ${c.metric}`);
      return;
    }
    if (
      c.op === "between" &&
      (c.value == null || c.value2 == null || c.value >= c.value2)
    )
      errors.push("Between requires an increasing numeric range.");
    if (!["increasing", "decreasing"].includes(c.op) && c.value == null)
      errors.push(`${c.metric}: threshold required.`);
    if (
      m.min_value != null &&
      [c.value, c.value2].some((v) => v != null && v < m.min_value!)
    )
      errors.push(`${m.label}: threshold is below ${m.min_value}.`);
    if (
      ["crosses_above", "crosses_below", "increasing", "decreasing"].includes(
        c.op,
      ) &&
      !m.supports_series
    )
      errors.push(`${m.label} does not support series operators.`);
    for (const [key, v] of Object.entries(c.params ?? {})) {
      if (["bars", "within_bars"].includes(key)) {
        if (typeof v !== "number" || !Number.isInteger(v) || v < 1)
          errors.push(`${key}: use a positive integer.`);
        continue;
      }
      const p = m.params.find((p) => p.name === key);
      if (!p) {
        errors.push(`Unknown parameter ${key}.`);
        continue;
      }
      if (p.choices && !p.choices.includes(v as never))
        errors.push(`${key}: choose a supported value.`);
      if (
        ["int", "float"].includes(p.type) &&
        (typeof v !== "number" ||
          (p.type === "int" && !Number.isInteger(v)) ||
          (p.min != null && Number(v) < p.min) ||
          (p.max != null && Number(v) > p.max))
      )
        errors.push(`${key}: invalid number.`);
    }
  }
  function group(g: Group) {
    if (g.op === "NOT" && g.items.length !== 1)
      errors.push("NOT requires one item.");
    g.items.forEach((i) => ("metric" in i ? condition(i) : group(i)));
  }
  if (q.filters) group(q.filters);
  for (const p of q.patterns ?? []) {
    if (p.source === "library" && !templates.some((t) => t.id === p.library_id))
      errors.push("Pattern is not in the Core library.");
    if (
      p.source === "drawn" &&
      (!p.points ||
        p.points.length < 8 ||
        p.points.length > 512 ||
        Math.max(...p.points) - Math.min(...p.points) < 1e-9)
    )
      errors.push("Draw a non-flat pattern with 8–512 points.");
    if (
      p.source === "token_window" &&
      (!p.token_window || p.token_window.end_ts <= p.token_window.start_ts)
    )
      errors.push("Invalid token window.");
    if (
      (p.source !== "library" && p.library_id != null) ||
      (p.source !== "drawn" && p.points != null) ||
      (p.source !== "token_window" && p.token_window != null)
    )
      errors.push("Pattern contains fields from another source.");
  }
  return errors;
}
