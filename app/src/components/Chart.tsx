import React from "react";
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  Polygon,
  Line,
  Polyline,
  Rect,
} from "react-native-svg";
import { View, Text } from "react-native";
import { color, styles } from "./ui";
export function Chart({
  series,
  overlay,
  height = 150,
  highlight,
  tint = color.mint,
  compact = false,
}: {
  series: number[];
  tint?: string;
  compact?: boolean;
  overlay?: number[];
  height?: number;
  highlight?: [number, number];
}) {
  const all = [...series, ...(overlay ?? [])].filter(Number.isFinite);
  if (!all.length)
    return <Text style={styles.muted}>No trading history available.</Text>;
  const low = Math.min(...all),
    range = Math.max(...all) - low || 1,
    w = compact ? 160 : 320,
    pad = compact ? 3 : 10;
  const line = (values: number[]) =>
    values
      .map(
        (v, i) =>
          `${pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2)},${height - pad - ((v - low) / range) * (height - pad * 2)}`,
      )
      .join(" ");
  const points = line(series);
  return (
    <View
      accessibilityLabel={compact ? "Pattern shape" : "Series chart"}
      accessible
    >
      <Svg
        width="100%"
        height={height}
        preserveAspectRatio="none"
        viewBox={`0 0 ${w} ${height}`}
      >
        <Defs>
          <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={tint} stopOpacity={0.18} />
            <Stop offset="1" stopColor={tint} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {!!series.length && (
          <Polygon
            points={`${pad},${height} ${points} ${w - pad},${height}`}
            fill="url(#area)"
          />
        )}
        {!compact &&
          [0.25, 0.5, 0.75].map((t) => (
            <Line
              key={t}
              x1="0"
              x2={w}
              y1={t * height}
              y2={t * height}
              stroke={color.border}
              strokeDasharray="3 6"
            />
          ))}
        {highlight && highlight[1] > highlight[0] && (
          <Rect
            x={pad + highlight[0] * (w - pad * 2)}
            y={0}
            width={(highlight[1] - highlight[0]) * (w - pad * 2)}
            height={height}
            fill={color.purple}
            opacity={0.12}
          />
        )}
        <Polyline
          points={points}
          fill="none"
          stroke={tint}
          strokeWidth={compact ? 2 : 2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {overlay && overlay.length > 0 && (
          <Polyline
            points={line(overlay)}
            fill="none"
            stroke={color.purple}
            strokeWidth="2"
            strokeDasharray="5 4"
          />
        )}
      </Svg>
    </View>
  );
}
