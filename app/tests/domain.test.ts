import { describe, it, expect } from "vitest";
import { sampleDrawing } from "../src/domain/drawing";
import { validateQuery, validateText } from "../src/domain/relevance";
import { number, usd, percent } from "../src/domain/format";
import type { Metric, Template } from "../src/api/types";
const metrics: Metric[] = [
  {
    id: "liquidity_usd",
    label: "Liquidity",
    unit: "usd",
    cost: "free",
    source: "coingecko",
    params: [],
    description: "",
    available: true,
    unavailable_reason: null,
    supports_series: false,
    min_value: 0,
  },
];
const templates: Template[] = [
  {
    id: "steady_uptrend",
    name: "Uptrend",
    description: "",
    points: [],
    default_series: "price",
    default_timeframe: "15m",
    tags: [],
    status: "stable",
    review: null,
  },
];
const valid = {
  mode: "analytics",
  filters: {
    op: "AND",
    items: [{ metric: "liquidity_usd", op: "gte", value: 50000 }],
  },
};
describe("drawing input", () => {
  it("resamples uniformly along x and inverts screen y", () => {
    const a = sampleDrawing([
      { x: 0, y: 1 },
      { x: 0.1, y: 0.9 },
      { x: 1, y: 0 },
    ]);
    expect(a).toHaveLength(64);
    a.forEach((v, i) => expect(v).toBeCloseTo(i / 63));
  });
  it("sorts backtracking and replaces repeated columns", () => {
    const a = sampleDrawing([
      { x: 0, y: 1 },
      { x: 1, y: 0 },
      { x: 0.5, y: 0.9 },
      { x: 0.5, y: 0.5 },
    ]);
    expect(a[32]).toBeCloseTo(32 / 63);
  });
  it.each(
    [
      [],
      [
        { x: 0, y: 0.5 },
        { x: 1, y: 0.5 },
      ],
      [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
      ],
      [
        { x: NaN, y: 0 },
        { x: 1, y: 1 },
      ],
    ].map((points) => ({ points })),
  )("rejects invalid or degenerate input %j", ({ points: p }) => {
    expect(() => sampleDrawing(p)).toThrow();
  });
  it("enforces the 8–512 sample contract", () => {
    expect(() =>
      sampleDrawing(
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        7,
      ),
    ).toThrow();
    expect(
      sampleDrawing(
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        512,
      ),
    ).toHaveLength(512);
  });
});
describe("relevance", () => {
  it("allows a valid Core query", () =>
    expect(validateQuery(valid, metrics, templates)).toEqual([]));
  it("accepts a drawn pattern without an LLM", () =>
    expect(
      validateQuery(
        {
          mode: "pattern",
          patterns: [
            {
              source: "drawn",
              points: [0, 1, 2, 3, 4, 5, 6, 7],
              timeframe: "5m",
            },
          ],
        },
        metrics,
        templates,
      ),
    ).toEqual([]));
  it.each([
    { mode: "analytics" },
    { ...valid, extra: "not supported" },
    { ...valid, limit: 201 },
    {
      mode: "pattern",
      patterns: [{ source: "library", library_id: "invented" }],
    },
    {
      ...valid,
      filters: {
        op: "NOT",
        items: [valid.filters.items[0], valid.filters.items[0]],
      },
    },
    {
      ...valid,
      filters: {
        op: "AND",
        items: [{ metric: "liquidity_usd", op: "gte", value: NaN }],
      },
    },
    {
      ...valid,
      filters: {
        op: "AND",
        items: [{ metric: "liquidity_usd", op: "gte", value: -1 }],
      },
    },
    {
      ...valid,
      filters: {
        op: "AND",
        items: [
          { metric: "liquidity_usd", op: "between", value: 5, value2: 1 },
        ],
      },
    },
  ])("blocks malformed or unsupported DSL %j", (q) =>
    expect(validateQuery(q, metrics, templates).length).toBeGreaterThan(0),
  );
  it("blocks short, blank and oversized text", () => {
    expect(validateText("  ")).not.toEqual([]);
    expect(validateText("a".repeat(1001))).not.toEqual([]);
    expect(validateText("rising volume")).toEqual([]);
  });
});
describe("missing values", () => {
  it("does not turn missing values into zero", () => {
    expect(number(null)).toBe("N/A");
    expect(usd(undefined)).toBe("N/A");
    expect(percent(null)).toBe("N/A");
    expect(usd(0)).toBe("$0");
  });
});
