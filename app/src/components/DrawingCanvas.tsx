import React, { useRef, useState } from "react";
import { PanResponder, Text, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import type { Point } from "../domain/drawing";
import { Button, color, Row, styles } from "./ui";
export function DrawingCanvas({
  onChange,
}: {
  onChange: (points: Point[]) => void;
}) {
  const [points, setPoints] = useState<Point[]>([]),
    [history, setHistory] = useState<Point[][]>([]);
  const live = useRef<Point[]>([]),
    width = useRef(300),
    start = useRef<Point[]>([]),
    change = useRef(onChange);
  change.current = onChange;
  const update = (p: Point[]) => {
    live.current = p;
    setPoints(p);
    change.current(p);
  };
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        start.current = [...live.current];
        const previous = start.current;
        setHistory((h) => [...h.slice(-19), previous]);
        const { locationX, locationY } = e.nativeEvent;
        update([{ x: locationX / width.current, y: locationY / 220 }]);
      },
      onPanResponderMove: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        update([
          ...live.current.slice(-4095),
          { x: locationX / width.current, y: locationY / 220 },
        ]);
      },
      onPanResponderTerminate: () => update(start.current),
    }),
  ).current;
  const endpoint = points.at(-1);
  return (
    <View style={{ gap: 12 }}>
      <View
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        {...responder.panHandlers}
        accessibilityLabel="Draw a price pattern from left to right"
        style={{
          height: 220,
          backgroundColor: color.bg,
          borderRadius: 14,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: color.border,
        }}
      >
        <Svg
          width="100%"
          height="220"
          viewBox="0 0 300 220"
          preserveAspectRatio="none"
        >
          {[60, 120, 180, 240].map((x) => (
            <Line
              key={x}
              x1={x}
              x2={x}
              y1={0}
              y2={220}
              stroke={color.border}
              strokeOpacity={0.55}
              strokeDasharray="2 6"
            />
          ))}
          {[55, 110, 165].map((y) => (
            <Line
              key={y}
              x1={0}
              x2={300}
              y1={y}
              y2={y}
              stroke={color.border}
              strokeDasharray="3 6"
            />
          ))}
          <Polyline
            points={points.map((p) => `${p.x * 300},${p.y * 220}`).join(" ")}
            stroke={color.mint}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
          {endpoint && (
            <Circle
              cx={endpoint.x * 300}
              cy={endpoint.y * 220}
              r={3.5}
              fill={color.mint}
            />
          )}
        </Svg>
        {points.length === 0 && (
          <Text
            pointerEvents="none"
            style={[
              styles.muted,
              { position: "absolute", alignSelf: "center", top: 96 },
            ]}
          >
            Draw the movement you’re looking for
          </Text>
        )}
      </View>
      <Row>
        <Button
          title="Undo"
          secondary
          disabled={!history.length}
          onPress={() => {
            update(history.at(-1) ?? []);
            setHistory(history.slice(0, -1));
          }}
        />
        <Button
          title="Clear"
          secondary
          disabled={!points.length}
          onPress={() => {
            setHistory([...history, points]);
            update([]);
          }}
        />
      </Row>
    </View>
  );
}
