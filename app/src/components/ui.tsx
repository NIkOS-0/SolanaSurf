import React, { useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
export const color = {
  bg: "#0C1010",
  panel: "#161C1B",
  border: "#303936",
  text: "#F2F4ED",
  muted: "#A6B3AC",
  mint: "#94F2D2",
  purple: "#C5ACFF",
  danger: "#FF9A9F",
};
export const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 36, gap: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  card: {
    backgroundColor: color.panel,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  h1: {
    color: color.text,
    fontSize: 38,
    fontWeight: "700",
    letterSpacing: -1.7,
  },
  h2: {
    color: color.text,
    fontSize: 19,
    fontWeight: "700",
    letterSpacing: -0.45,
  },
  text: { color: color.text, fontSize: 15, lineHeight: 22 },
  muted: { color: color.muted, fontSize: 13, lineHeight: 20 },
  label: {
    color: color.mint,
    fontSize: 11,
    letterSpacing: 1.2,
    fontWeight: "700",
  },
  input: {
    color: color.text,
    fontSize: 16,
    backgroundColor: color.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.border,
    padding: 14,
    minHeight: 50,
  },
  button: {
    minHeight: 48,
    backgroundColor: color.mint,
    borderRadius: 24,
    paddingHorizontal: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonText: { color: color.bg, fontWeight: "700", fontSize: 14 },
  chip: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    minHeight: 44,
    justifyContent: "center",
  },
  error: { color: color.danger, fontSize: 14, lineHeight: 21 },
});
export const T = ({
  children,
  muted = false,
}: React.PropsWithChildren<{ muted?: boolean }>) => (
  <Text style={muted ? styles.muted : styles.text}>{children}</Text>
);
export const Card = ({ children }: React.PropsWithChildren) => (
  <View style={styles.card}>{children}</View>
);
export const Row = ({ children }: React.PropsWithChildren) => (
  <View style={styles.row}>{children}</View>
);
export const Page = ({ children }: React.PropsWithChildren) => (
  <ScrollView
    showsVerticalScrollIndicator={false}
    keyboardShouldPersistTaps="handled"
    contentContainerStyle={styles.page}
  >
    {children}
  </ScrollView>
);
export const Title = ({
  eyebrow,
  title,
  sub,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
}) => (
  <View style={{ gap: 9 }}>
    {eyebrow && <Text style={styles.label}>{eyebrow}</Text>}
    <Text accessibilityRole="header" style={styles.h1}>
      {title}
    </Text>
    {sub && <T muted>{sub}</T>}
  </View>
);
export const Button = ({
  title,
  onPress,
  secondary = false,
  disabled = false,
  busy = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={title}
    disabled={disabled || busy}
    onPress={onPress}
    style={({ pressed }) => [
      styles.button,
      secondary && {
        backgroundColor: "#232C29",
        borderWidth: 1,
        borderColor: color.border,
      },
      (disabled || busy) && { opacity: 0.45 },
      pressed && { opacity: 0.7 },
    ]}
  >
    {busy ? (
      <ActivityIndicator color={color.bg} />
    ) : (
      <Text style={[styles.buttonText, secondary && { color: color.text }]}>
        {title}
      </Text>
    )}
  </Pressable>
);
export const Chip = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected }}
    onPress={onPress}
    style={[
      styles.chip,
      selected && { borderColor: color.mint, backgroundColor: "#12332F" },
    ]}
  >
    <Text style={{ color: selected ? color.mint : color.muted, fontSize: 13 }}>
      {label}
    </Text>
  </Pressable>
);
export const Input = (props: TextInputProps) => (
  <TextInput
    placeholderTextColor={color.muted}
    selectionColor={color.mint}
    {...props}
    style={[styles.input, props.style]}
  />
);
export const ErrorBox = ({ error }: { error: unknown }) =>
  error ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {error instanceof Error ? error.message : String(error)}
    </Text>
  ) : null;
export const Loading = () => (
  <ActivityIndicator
    accessibilityLabel="Loading"
    color={color.mint}
    style={{ padding: 24 }}
  />
);
export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ minWidth: "43%", flexGrow: 1, gap: 5 }}>
      <T muted>{label}</T>
      <Text
        style={{
          color: color.text,
          fontSize: 19,
          fontVariant: ["tabular-nums"],
          fontWeight: "600",
        }}
      >
        {value}
      </Text>
    </View>
  );
}

export function Disclosure({
  title,
  children,
}: React.PropsWithChildren<{ title: string }>) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          minHeight: 44,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderColor: color.border,
          opacity: pressed ? 0.65 : 1,
        })}
      >
        <Text style={[styles.muted, { flex: 1, fontWeight: "600" }]}>
          {title}
        </Text>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={16}
          color={color.muted}
        />
      </Pressable>
      {open && children}
    </View>
  );
}
