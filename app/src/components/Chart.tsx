import React from "react";
import Svg, { Line, Polyline, Rect } from "react-native-svg";
import { View, Text } from "react-native";
import { color, styles } from "./ui";
export function Chart({
  series,
  overlay,
  height = 150,
  highlight,
}: {
  series: number[];
  overlay?: number[];
  height?: number;
  highlight?: [number, number];
}) {
  const all = [...series, ...(overlay ?? [])].filter(Number.isFinite);
  if (!all.length)
    return <Text style={styles.muted}>No trading history available.</Text>;
  const low = Math.min(...all),
    range = Math.max(...all) - low || 1,
    w = 320,
    pad = 10;
  const line = (values: number[]) =>
    values
      .map(
        (v, i) =>
          `${pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2)},${height - pad - ((v - low) / range) * (height - pad * 2)}`,
      )
      .join(" ");
  return (
    <View accessibilityLabel="Market chart" accessible>
      <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`}>
        {[0.25, 0.5, 0.75].map((t) => (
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
          points={line(series)}
          fill="none"
          stroke={color.mint}
          strokeWidth="2.5"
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
