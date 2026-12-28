import { Platform, Pressable, StyleSheet, Text, type StyleProp, type TextStyle, type ViewStyle } from "react-native";

import { useRacoTheme } from "@/theme/tokens";

export type TactileVariant = "primary" | "emerald" | "amber" | "coral" | "violet" | "neutral";

interface TactileButtonProps {
  label: string;
  onPress?: () => void;
  variant?: TactileVariant;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: "sm" | "md" | "lg";
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  leftIcon?: string;
}

export function TactileButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  fullWidth = false,
  size = "md",
  style,
  textStyle,
  leftIcon,
}: TactileButtonProps) {
  const theme = useRacoTheme();
  const { colors } = theme;

  const palette = {
    primary: { bg: colors.accent, border: colors.accentBorder, text: colors.textOnAccent },
    emerald: { bg: colors.emerald, border: colors.emeraldBorder, text: colors.textOnAccent },
    amber: { bg: colors.amber, border: colors.amberBorder, text: colors.map.goldBtnText },
    coral: { bg: colors.coral, border: colors.coralBorder, text: colors.textOnAccent },
    violet: { bg: colors.violet, border: colors.violetBorder, text: colors.textOnAccent },
    neutral: { bg: colors.surface, border: colors.borderStrong, text: colors.text },
  }[variant];

  const padY = size === "sm" ? 8 : size === "lg" ? 15 : 12;
  const padX = size === "sm" ? 14 : size === "lg" ? 22 : 18;
  const fontSize = size === "sm" ? 13 : size === "lg" ? 16 : 14;

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: disabled ? colors.surfaceMuted : palette.bg,
          borderColor: disabled ? colors.border : palette.border,
          borderRadius: theme.radii.md,
          borderWidth: 2,
          borderBottomWidth: pressed && !disabled ? 2 : 5,
          transform: [{ translateY: pressed && !disabled ? 3 : 0 }],
          paddingVertical: padY,
          paddingHorizontal: padX,
          alignSelf: fullWidth ? "stretch" : "auto",
          opacity: disabled ? 0.65 : 1,
        },
        Platform.OS === "web" && !disabled && styles.pointer,
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          { color: disabled ? colors.textMuted : palette.text, fontSize },
          textStyle,
        ]}
      >
        {leftIcon ? `${leftIcon}  ${label}` : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  label: {
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  pointer: {
    cursor: "pointer" as "auto",
  },
});
