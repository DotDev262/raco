import { router } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

interface TopStatsBarProps {
  title?: string;
}

export function TopStatsBar({ title }: TopStatsBarProps) {
  const theme = useRacoTheme();
  const { colors } = theme;
  const streakDays = useRacoStore((s) => s.streakDays);
  const hearts = useRacoStore((s) => s.hearts);

  return (
    <View style={styles.bar}>
      {title ? (
        <Text style={[styles.screenTitle, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
      ) : (
        <Pressable
          onPress={() => router.push("/menu")}
          accessibilityRole="button"
          accessibilityLabel="Learner profile"
          style={({ pressed }) => [
            styles.avatarBtn,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderBottomWidth: pressed ? 2 : 4,
              transform: [{ translateY: pressed ? 2 : 0 }],
            },
            Platform.OS === "web" && styles.pointer,
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: colors.emeraldSoft }]}>
            <Text style={styles.avatarText}>🦝</Text>
          </View>
        </Pressable>
      )}

      <View style={styles.counters}>
        <Pressable
          onPress={() => router.push("/quest")}
          accessibilityRole="button"
          accessibilityLabel={`${streakDays} day streak`}
          style={({ pressed }) => [
            styles.pill,
            {
              backgroundColor: colors.amberSoft,
              borderColor: colors.amberBorder,
              borderBottomWidth: pressed ? 2 : 4,
              transform: [{ translateY: pressed ? 2 : 0 }],
            },
            Platform.OS === "web" && styles.pointer,
          ]}
        >
          <Text style={styles.icon}>🔥</Text>
          <Text style={[styles.pillValue, { color: colors.amberText }]}>
            {streakDays}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push("/quest")}
          accessibilityRole="button"
          accessibilityLabel={`${hearts} hearts remaining`}
          style={({ pressed }) => [
            styles.pill,
            {
              backgroundColor: colors.coralSoft,
              borderColor: colors.coralBorder,
              borderBottomWidth: pressed ? 2 : 4,
              transform: [{ translateY: pressed ? 2 : 0 }],
            },
            Platform.OS === "web" && styles.pointer,
          ]}
        >
          <Text style={styles.icon}>❤️</Text>
          <Text style={[styles.pillValue, { color: colors.coralText }]}>
            {hearts}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.25,
  },
  avatarBtn: {
    borderRadius: 9999,
    padding: 2,
    borderWidth: 2,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 20,
  },
  counters: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 2,
  },
  icon: {
    fontSize: 15,
  },
  pillValue: {
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  pointer: {
    cursor: "pointer" as "auto",
  },
});
