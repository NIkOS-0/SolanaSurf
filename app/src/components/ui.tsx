import React from "react";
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
  bg: "#080D15",
  panel: "#111B29",
  border: "#233246",
  text: "#ECF3F8",
  muted: "#8B9DB3",
  mint: "#64F3CE",
  purple: "#AA8BFA",
  danger: "#FF9A9F",
};
export const styles = StyleSheet.create({
  page: { padding: 22, paddingBottom: 40, gap: 20 },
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
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  h1: {
    color: color.text,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -1.2,
  },
  h2: { color: color.text, fontSize: 20, fontWeight: "600" },
  text: { color: color.text, fontSize: 15, lineHeight: 22 },
  muted: { color: color.muted, fontSize: 13, lineHeight: 20 },
  label: {
    color: color.mint,
    fontSize: 11,
    letterSpacing: 2,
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
    borderRadius: 13,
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
    paddingVertical: 11,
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
  eyebrow: string;
  title: string;
  sub?: string;
}) => (
  <View style={{ gap: 9 }}>
    <Text style={styles.label}>{eyebrow}</Text>
    <Text style={styles.h1}>{title}</Text>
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
      secondary && { backgroundColor: color.border },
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
      <Text style={{ color: color.text, fontSize: 18, fontWeight: "600" }}>
        {value}
      </Text>
    </View>
  );
}
