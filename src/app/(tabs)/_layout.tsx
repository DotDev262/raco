import { router, Tabs, usePathname } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useResponsive } from "@/hooks/useResponsive";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

type TabKey = "home" | "quest" | "compete" | "socials" | "menu";

interface NavItemConfig {
  key: TabKey;
  routeName: string;
  href: "/" | "/quest" | "/competition" | "/socials" | "/menu";
  label: string;
  symbol: string;
}

const NAV_ITEMS: NavItemConfig[] = [
  { key: "home", routeName: "index", href: "/", label: "Home", symbol: "◈" },
  { key: "quest", routeName: "quest", href: "/quest", label: "Quests", symbol: "✦" },
  { key: "compete", routeName: "competition", href: "/competition", label: "Compete", symbol: "△" },
  { key: "socials", routeName: "socials", href: "/socials", label: "Socials", symbol: "◎" },
  { key: "menu", routeName: "menu", href: "/menu", label: "Menu", symbol: "≡" },
];

function useActiveTabStyle(tabKey: TabKey) {
  const { colors } = useRacoTheme();

  return {
    home: {
      bg: colors.emeraldSoft,
      border: colors.emerald,
      text: colors.emeraldText,
      icon: colors.emerald,
    },
    quest: {
      bg: colors.amberSoft,
      border: colors.amberBorder,
      text: colors.amberText,
      icon: colors.amberBorder,
    },
    compete: {
      bg: colors.accentSoft,
      border: colors.accentBorder,
      text: colors.accentText,
      icon: colors.accent,
    },
    socials: {
      bg: colors.violetSoft,
      border: colors.violetBorder,
      text: colors.violetText,
      icon: colors.violet,
    },
    menu: {
      bg: colors.surfaceMuted,
      border: colors.borderStrong,
      text: colors.text,
      icon: colors.text,
    },
  }[tabKey];
}

interface TabGlyphProps {
  tabKey: TabKey;
  label: string;
  symbol: string;
  focused: boolean;
  showDot?: boolean;
}

function TabGlyph({ tabKey, label, symbol, focused, showDot }: TabGlyphProps) {
  const theme = useRacoTheme();
  const { colors } = theme;
  const activeStyle = useActiveTabStyle(tabKey);

  return (
    <View
      style={[
        styles.tabItem,
        {
          backgroundColor: focused ? activeStyle.bg : "transparent",
          borderColor: focused ? activeStyle.border : "transparent",
          borderWidth: focused ? 2 : 0,
        },
      ]}
    >
      <View style={styles.iconWrap}>
        <Text
          style={[
            styles.symbol,
            { color: focused ? activeStyle.icon : tabKey === "menu" ? colors.textMuted : activeStyle.icon },
          ]}
        >
          {symbol}
        </Text>
        {showDot ? (
          <View
            style={[
              styles.dotBadge,
              { backgroundColor: colors.coral, borderColor: colors.tabBarBg },
            ]}
          />
        ) : null}
      </View>
      <Text
        style={[
          styles.label,
          { color: focused ? activeStyle.text : colors.textSecondary },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

interface SidebarRailItemProps {
  item: NavItemConfig;
  focused: boolean;
  expanded: boolean;
  weakCount: number;
}

function SidebarRailItem({ item, focused, expanded, weakCount }: SidebarRailItemProps) {
  const theme = useRacoTheme();
  const { colors } = theme;
  const activeStyle = useActiveTabStyle(item.key);
  const showDot = item.key === "quest" && weakCount > 0;

  return (
    <Pressable
      onPress={() => router.navigate(item.href)}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={item.label}
      style={({ pressed }) => [
        styles.railItem,
        expanded ? styles.railItemExpanded : styles.railItemCollapsed,
        {
          backgroundColor: focused ? activeStyle.bg : "transparent",
          borderColor: focused ? activeStyle.border : "transparent",
          borderWidth: focused ? 2 : 0,
          borderBottomWidth: focused ? (pressed ? 2 : 4) : 0,
          transform: [{ translateY: focused && pressed ? 2 : 0 }],
        },
        Platform.OS === "web" && styles.pointer,
      ]}
    >
      <View style={styles.iconWrap}>
        <Text
          style={[
            styles.railSymbol,
            { color: focused ? activeStyle.icon : item.key === "menu" ? colors.textMuted : activeStyle.icon },
          ]}
        >
          {item.symbol}
        </Text>
        {showDot && !expanded ? (
          <View
            style={[
              styles.dotBadge,
              { backgroundColor: colors.coral, borderColor: colors.tabBarBg },
            ]}
          />
        ) : null}
      </View>

      {expanded ? (
        <View style={styles.railLabelRow}>
          <Text
            style={[
              styles.railLabel,
              { color: focused ? activeStyle.text : colors.textSecondary },
            ]}
            numberOfLines={1}
          >
            {item.label}
          </Text>
          {showDot ? (
            <View
              style={[
                styles.railCountBadge,
                { backgroundColor: colors.coral, borderColor: colors.coralBorder },
              ]}
            >
              <Text style={styles.railCountText}>{weakCount}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

function SidebarRail({ expanded, weakCount }: { expanded: boolean; weakCount: number }) {
  const theme = useRacoTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  const activeKey: TabKey = pathname.startsWith("/quest")
    ? "quest"
    : pathname.startsWith("/competition")
      ? "compete"
      : pathname.startsWith("/socials")
        ? "socials"
        : pathname.startsWith("/menu")
          ? "menu"
          : "home";

  return (
    <View
      style={[
        styles.rail,
        {
          width: expanded ? 240 : 84,
          backgroundColor: colors.tabBarBg,
          borderRightColor: colors.tabBarBorder,
          paddingTop: Math.max(20, insets.top + 12),
          paddingBottom: Math.max(20, insets.bottom + 12),
          paddingHorizontal: expanded ? 16 : 12,
        },
      ]}
    >
      <Pressable
        onPress={() => router.navigate("/")}
        accessibilityRole="button"
        accessibilityLabel="Raco Home"
        style={[
          styles.brandRow,
          !expanded && styles.brandRowCollapsed,
          Platform.OS === "web" && styles.pointer,
        ]}
      >
        <View
          style={[
            styles.brandAvatar,
            { backgroundColor: colors.emeraldSoft, borderColor: colors.emeraldBorder },
          ]}
        >
          <Text style={styles.brandEmoji}>🦝</Text>
        </View>
        {expanded ? (
          <Text style={[styles.brandText, { color: colors.text }]}>raco</Text>
        ) : null}
      </Pressable>

      <View style={styles.railNavList}>
        {NAV_ITEMS.map((item) => (
          <SidebarRailItem
            key={item.key}
            item={item}
            focused={activeKey === item.key}
            expanded={expanded}
            weakCount={weakCount}
          />
        ))}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const { isPhone, isDesktop } = useResponsive();
  const weakCount = useRacoStore((s) => s.weakQueue.length);

  return (
    <View
      style={[
        styles.shell,
        {
          flexDirection: isPhone ? "column" : "row",
          backgroundColor: colors.canvas,
        },
      ]}
    >
      {!isPhone ? <SidebarRail expanded={isDesktop} weakCount={weakCount} /> : null}

      <View style={styles.contentWrap}>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarShowLabel: false,
            tabBarStyle: isPhone
              ? {
                  backgroundColor: colors.tabBarBg,
                  borderTopWidth: 2,
                  borderTopColor: colors.tabBarBorder,
                  height: 76,
                  paddingTop: 6,
                  paddingBottom: 10,
                  paddingHorizontal: 4,
                }
              : { display: "none" },
            tabBarItemStyle: {
              justifyContent: "center",
              alignItems: "center",
            },
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: "Home",
              tabBarIcon: ({ focused }) => (
                <TabGlyph tabKey="home" symbol="◈" label="Home" focused={focused} />
              ),
            }}
          />
          <Tabs.Screen
            name="quest"
            options={{
              title: "Quests",
              tabBarIcon: ({ focused }) => (
                <TabGlyph
                  tabKey="quest"
                  symbol="✦"
                  label="Quests"
                  focused={focused}
                  showDot={weakCount > 0}
                />
              ),
            }}
          />
          <Tabs.Screen
            name="competition"
            options={{
              title: "Compete",
              tabBarIcon: ({ focused }) => (
                <TabGlyph tabKey="compete" symbol="△" label="Compete" focused={focused} />
              ),
            }}
          />
          <Tabs.Screen
            name="socials"
            options={{
              title: "Socials",
              tabBarIcon: ({ focused }) => (
                <TabGlyph tabKey="socials" symbol="◎" label="Socials" focused={focused} />
              ),
            }}
          />
          <Tabs.Screen
            name="menu"
            options={{
              title: "Menu",
              tabBarIcon: ({ focused }) => (
                <TabGlyph tabKey="menu" symbol="≡" label="Menu" focused={focused} />
              ),
            }}
          />
        </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    overflow: "hidden",
  },
  contentWrap: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
  },
  pointer: {
    cursor: "pointer" as "auto",
  },
  rail: {
    borderRightWidth: 2,
    gap: 20,
    flexShrink: 0,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 6,
  },
  brandRowCollapsed: {
    justifyContent: "center",
    paddingHorizontal: 0,
  },
  brandAvatar: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 2,
    borderBottomWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  brandEmoji: {
    fontSize: 22,
  },
  brandText: {
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  railNavList: {
    gap: 8,
  },
  railItem: {
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
  },
  railItemExpanded: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 12,
  },
  railItemCollapsed: {
    width: 56,
    height: 52,
    alignSelf: "center",
    justifyContent: "center",
  },
  railSymbol: {
    fontSize: 21,
  },
  railLabelRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  railLabel: {
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  railCountBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  railCountText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  tabItem: {
    minWidth: 64,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  iconWrap: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  symbol: {
    fontSize: 19,
  },
  label: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  dotBadge: {
    position: "absolute",
    top: -1,
    right: -7,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
});