export type Point = { x: number; y: number };
/** Input coordinates are fractions of the canvas, independent of screen density. */
export function sampleDrawing(points: Point[], count = 64): number[] {
  if (!Number.isInteger(count) || count < 8 || count > 512)
    throw new Error("Use 8–512 samples.");
  if (
    points.length < 2 ||
    points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))
  )
    throw new Error("Draw a continuous line first.");
  // Last observation wins at each x; a backwards stroke overwrites that section of the line.
  const columns = new Map<number, number>();
  points.forEach((p) =>
    columns.set(
      Math.round(Math.max(0, Math.min(1, p.x)) * 10000),
      1 - Math.max(0, Math.min(1, p.y)),
    ),
  );
  const sorted = [...columns].sort((a, b) => a[0] - b[0]);
  const first = sorted[0]!,
    last = sorted[sorted.length - 1]!;
  if (last[0] - first[0] < 500)
    throw new Error("Draw across at least 5% of the canvas.");
  const ys = sorted.map((p) => p[1]);
  if (Math.max(...ys) - Math.min(...ys) < 0.01)
    throw new Error("Add a rise or fall; the line is too flat.");
  let j = 0;
  return Array.from({ length: count }, (_, i) => {
    const x = first[0] + ((last[0] - first[0]) * i) / (count - 1);
    while (j < sorted.length - 2 && sorted[j + 1]![0] < x) j++;
    const a = sorted[j]!,
      b = sorted[j + 1]!;
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  });
}
