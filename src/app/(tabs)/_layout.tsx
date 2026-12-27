import { Tabs } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

type TabKey = "home" | "quest" | "compete" | "socials" | "menu";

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

  const activeStyle = {
    home: {
      bg: colors.emeraldSoft,
      border: colors.emerald,
      text: theme.isDark ? "#C8F7A8" : "#1E4D00",
      icon: colors.emerald,
    },
    quest: {
      bg: colors.amberSoft,
      border: colors.amberBorder,
      text: theme.isDark ? "#FFE484" : "#5C4000",
      icon: colors.amberBorder,
    },
    compete: {
      bg: colors.accentSoft,
      border: colors.accentBorder,
      text: theme.isDark ? "#BCE8FF" : "#00466B",
      icon: colors.accent,
    },
    socials: {
      bg: colors.accentSoft,
      border: colors.violetBorder,
      text: colors.text,
      icon: colors.violet,
    },
    menu: {
      bg: colors.surfaceMuted,
      border: colors.textMuted,
      text: colors.text,
      icon: colors.text,
    },
  }[tabKey];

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

export default function TabsLayout() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const weakCount = useRacoStore((s) => s.weakQueue.length);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopWidth: 2,
          borderTopColor: colors.tabBarBorder,
          height: 76,
          paddingTop: 6,
          paddingBottom: 10,
          paddingHorizontal: 4,
        },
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
            <TabGlyph tabKey="home" symbol="🧭" label="Home" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="quest"
        options={{
          title: "Quest",
          tabBarIcon: ({ focused }) => (
            <TabGlyph
              tabKey="quest"
              symbol="🎁"
              label="Quest"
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
            <TabGlyph tabKey="compete" symbol="🛡️" label="Compete" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="socials"
        options={{
          title: "Socials",
          tabBarIcon: ({ focused }) => (
            <TabGlyph tabKey="socials" symbol="👥" label="Socials" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: "Menu",
          tabBarIcon: ({ focused }) => (
            <TabGlyph tabKey="menu" symbol="🎛️" label="Menu" focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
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
