import { useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useRacoTheme } from "@/theme/tokens";

export interface SnapshotData {
  completedCount: number;
  totalCount: number;
  streakDays: number;
  recoveryRate: number | null;
  xp: number;
  language: string;
}

interface SnapshotShareModalProps {
  visible: boolean;
  onClose: () => void;
  data: SnapshotData;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function renderSnapshotToBlob(data: SnapshotData, isDark: boolean): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve(null);
      return;
    }

    const size = 1080;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      resolve(null);
      return;
    }

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, size, size);
    if (isDark) {
      grad.addColorStop(0, "#131F24");
      grad.addColorStop(1, "#1E3038");
    } else {
      grad.addColorStop(0, "#FFFDF7");
      grad.addColorStop(1, "#E2F9D1");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle decorative circles
    ctx.fillStyle = isDark ? "rgba(88, 204, 2, 0.08)" : "rgba(88, 204, 2, 0.14)";
    ctx.beginPath();
    ctx.arc(920, 140, 220, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isDark ? "rgba(245, 196, 81, 0.07)" : "rgba(255, 200, 0, 0.16)";
    ctx.beginPath();
    ctx.arc(140, 960, 200, 0, Math.PI * 2);
    ctx.fill();

    // Main Card
    const cardX = 72;
    const cardY = 96;
    const cardW = size - 144;
    const cardH = size - 192;

    // Ledge shadow
    ctx.fillStyle = isDark ? "#0D1518" : "#46A302";
    drawRoundedRect(ctx, cardX, cardY + 12, cardW, cardH, 52);
    ctx.fill();

    // Card surface
    ctx.fillStyle = isDark ? "#1C2A30" : "#FFFFFF";
    ctx.strokeStyle = isDark ? "#58CC02" : "#46A302";
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 52);
    ctx.fill();
    ctx.stroke();

    // Brand badge
    ctx.fillStyle = isDark ? "#1E4620" : "#E2F9D1";
    ctx.strokeStyle = "#46A302";
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, cardX + 64, cardY + 64, 112, 112, 32);
    ctx.fill();
    ctx.stroke();
    ctx.font = "64px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🦝", cardX + 120, cardY + 124);

    // Header text
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = isDark ? "#C8F7A8" : "#1E4D00";
    ctx.font = "900 54px system-ui, -apple-system, sans-serif";
    ctx.fillText("Raco Snapshot", cardX + 204, cardY + 118);

    ctx.fillStyle = isDark ? "#94A3B8" : "#475569";
    ctx.font = '700 30px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Coding mastery (${data.language})`,
      cardX + 204,
      cardY + 162,
    );

    // Progress bar
    const pct =
      data.totalCount === 0
        ? 0
        : Math.min(1, data.completedCount / Math.max(1, data.totalCount));
    const barX = cardX + 64;
    const barY = cardY + 236;
    const barW = cardW - 128;
    const barH = 38;

    ctx.fillStyle = isDark ? "#2B3E47" : "#EFECE1";
    drawRoundedRect(ctx, barX, barY, barW, barH, 19);
    ctx.fill();

    if (pct > 0) {
      ctx.fillStyle = "#58CC02";
      drawRoundedRect(ctx, barX, barY, Math.max(38, barW * pct), barH, 19);
      ctx.fill();
    }

    ctx.fillStyle = isDark ? "#F1F5F9" : "#1E293B";
    ctx.font = "800 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      `${Math.round(pct * 100)}% curriculum cleared`,
      barX,
      barY + 82,
    );

    // 3 Stat Tiles
    const tiles = [
      {
        label: "Drills won",
        value: `${data.completedCount}/${data.totalCount}`,
        bg: isDark ? "#1E4620" : "#E2F9D1",
        border: "#46A302",
        fg: isDark ? "#C8F7A8" : "#1E4D00",
      },
      {
        label: "Streak",
        value: `${data.streakDays}d`,
        bg: isDark ? "#4D3800" : "#FFF3C4",
        border: "#E5A500",
        fg: isDark ? "#FFE484" : "#5C4000",
      },
      {
        label: "Accuracy",
        value: data.recoveryRate === null ? "—" : `${data.recoveryRate}%`,
        bg: isDark ? "#0B3A53" : "#DCF3FF",
        border: "#1899D6",
        fg: isDark ? "#BCE8FF" : "#00466B",
      },
    ];

    const tileGap = 24;
    const tileW = (barW - tileGap * 2) / 3;
    const tileH = 220;
    const tileY = barY + 126;

    tiles.forEach((tile, i) => {
      const tx = barX + i * (tileW + tileGap);
      ctx.fillStyle = tile.bg;
      ctx.strokeStyle = tile.border;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, tx, tileY, tileW, tileH, 32);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = tile.fg;
      ctx.font = "900 58px system-ui, -apple-system, sans-serif";
      ctx.fillText(tile.value, tx + tileW / 2, tileY + 108);

      ctx.fillStyle = isDark ? "#CBD5E1" : "#475569";
      ctx.font = "800 22px system-ui, -apple-system, sans-serif";
      ctx.fillText(tile.label, tx + tileW / 2, tileY + 162);
    });

    // XP Pill Footer
    const xpY = tileY + tileH + 56;
    ctx.fillStyle = isDark ? "#2B3E47" : "#F7F4EB";
    ctx.strokeStyle = isDark ? "#37464F" : "#D5D9E2";
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, barX, xpY, barW, 92, 26);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = isDark ? "#FFE484" : "#5C4000";
    ctx.font = "900 36px system-ui, -apple-system, sans-serif";
    ctx.fillText(`⚡ ${data.xp.toLocaleString()} Total XP earned on Raco`, size / 2, xpY + 58);

    // Bottom tagline
    ctx.fillStyle = isDark ? "#64748B" : "#64748B";
    ctx.font = '700 24px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText("raco — learn DSA, shell, git, and vim interactively", size / 2, cardY + cardH - 42);

    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

export function SnapshotShareModal({ visible, onClose, data }: SnapshotShareModalProps) {
  const theme = useRacoTheme();
  const { colors } = theme;
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pct =
    data.totalCount === 0
      ? 0
      : Math.round((data.completedCount / Math.max(1, data.totalCount)) * 100);

  const shareText = `I cleared ${data.completedCount}/${data.totalCount} drills (${pct}%) with a ${data.streakDays}d streak and ${data.xp.toLocaleString()} XP on Raco!`;

  const triggerDownload = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `raco-snapshot-${data.completedCount}of${data.totalCount}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownload = async () => {
    setBusy(true);
    setStatusMsg(null);
    if (Platform.OS === "web") {
      const blob = await renderSnapshotToBlob(data, theme.isDark);
      if (blob) {
        triggerDownload(blob);
        setStatusMsg("PNG downloaded — ready to post!");
      } else {
        setStatusMsg("Could not export image.");
      }
    } else {
      await Share.share({ title: "Raco Mastery Snapshot", message: shareText });
    }
    setBusy(false);
  };

  const handleShare = async () => {
    setBusy(true);
    setStatusMsg(null);

    if (Platform.OS === "web") {
      const blob = await renderSnapshotToBlob(data, theme.isDark);
      if (blob) {
        const file = new File([blob], "raco-snapshot.png", { type: "image/png" });
        if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({
              title: "Raco Mastery Snapshot",
              text: shareText,
              files: [file],
            });
            setStatusMsg("Shared!");
            setBusy(false);
            return;
          } catch {
            // User cancelled or browser blocked; fall through to clipboard/download.
          }
        }

        // Try copying PNG image to clipboard if available.
        if (
          typeof navigator !== "undefined" &&
          navigator.clipboard?.write &&
          typeof ClipboardItem !== "undefined"
        ) {
          try {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            setStatusMsg("Image copied! Paste into any social app.");
            setBusy(false);
            return;
          } catch {
            // Fall back to download.
          }
        }

        triggerDownload(blob);
        setStatusMsg("Downloaded PNG for sharing!");
      }
    } else {
      await Share.share({ title: "Raco Mastery Snapshot", message: shareText });
    }

    setBusy(false);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.dialog,
            { backgroundColor: colors.canvas, borderColor: colors.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Preview Card */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.isDark ? "#1C2A30" : colors.surface,
                borderColor: colors.emeraldBorder,
              },
            ]}
          >
            <View style={styles.cardHeader}>
              <View
                style={[
                  styles.mascotBox,
                  { backgroundColor: colors.emeraldSoft, borderColor: colors.emeraldBorder },
                ]}
              >
                <Text style={styles.mascotEmoji}>🦝</Text>
              </View>
              <View style={styles.headerCopy}>
                <Text
                  style={[styles.cardTitle, { color: theme.isDark ? "#C8F7A8" : "#1E4D00" }]}
                >
                  Raco Snapshot
                </Text>
                <Text style={[styles.cardSub, { color: colors.textSecondary }]}>
                  Coding mastery ({data.language})
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.progressTrack,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  { width: `${pct}%`, backgroundColor: colors.emerald },
                ]}
              />
            </View>
            <Text style={[styles.progressLabel, { color: colors.text }]}>
              {pct}% curriculum cleared
            </Text>

            <View style={styles.tileRow}>
              <View
                style={[
                  styles.tile,
                  { backgroundColor: colors.emeraldSoft, borderColor: colors.emeraldBorder },
                ]}
              >
                <Text style={[styles.tileVal, { color: theme.isDark ? "#C8F7A8" : "#1E4D00" }]}>
                  {data.completedCount}/{data.totalCount}
                </Text>
                <Text style={[styles.tileLbl, { color: colors.textSecondary }]}>Drills Won</Text>
              </View>
              <View
                style={[
                  styles.tile,
                  { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder },
                ]}
              >
                <Text style={[styles.tileVal, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
                  {data.streakDays}d
                </Text>
                <Text style={[styles.tileLbl, { color: colors.textSecondary }]}>Streak</Text>
              </View>
              <View
                style={[
                  styles.tile,
                  { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
                ]}
              >
                <Text style={[styles.tileVal, { color: theme.isDark ? "#BCE8FF" : "#00466B" }]}>
                  {data.recoveryRate === null ? "—" : `${data.recoveryRate}%`}
                </Text>
                <Text style={[styles.tileLbl, { color: colors.textSecondary }]}>Recovery</Text>
              </View>
            </View>

            <View
              style={[
                styles.xpBar,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.xpText, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
                ⚡ {data.xp.toLocaleString()} Total XP
              </Text>
            </View>
          </View>

          {statusMsg ? (
            <Text style={[styles.statusText, { color: colors.emerald }]}>{statusMsg}</Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              disabled={busy}
              onPress={handleDownload}
              accessibilityRole="button"
              accessibilityLabel={Platform.OS === "web" ? "Export snapshot as PNG image" : "Share snapshot"}
              accessibilityState={{ disabled: busy }}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: colors.emerald,
                  borderColor: colors.emeraldBorder,
                  borderBottomWidth: pressed ? 2 : 5,
                  transform: [{ translateY: pressed ? 3 : 0 }],
                  opacity: busy ? 0.7 : 1,
                },
                Platform.OS === "web" && styles.pointer,
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {Platform.OS === "web" ? "Export PNG" : "Share"}
              </Text>
            </Pressable>

            {Platform.OS === "web" ? (
              <Pressable
                disabled={busy}
                onPress={handleShare}
                accessibilityRole="button"
                accessibilityLabel="Copy or share snapshot image"
                accessibilityState={{ disabled: busy }}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: colors.accent,
                    borderColor: colors.accentBorder,
                    borderBottomWidth: pressed ? 2 : 5,
                    transform: [{ translateY: pressed ? 3 : 0 }],
                    opacity: busy ? 0.7 : 1,
                  },
                  styles.pointer,
                ]}
              >
                <Text style={styles.shareBtnText}>Copy or share</Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close snapshot preview"
            style={({ pressed }) => [
              styles.closeBtn,
              { opacity: pressed ? 0.7 : 1 },
              Platform.OS === "web" && styles.pointer,
            ]}
          >
            <Text style={[styles.closeText, { color: colors.textSecondary }]}>Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  dialog: {
    width: "100%",
    maxWidth: 440,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderRadius: 28,
    padding: 18,
    gap: 14,
  },
  card: {
    borderWidth: 2,
    borderBottomWidth: 6,
    borderRadius: 24,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  mascotBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  mascotEmoji: { fontSize: 26 },
  headerCopy: { flex: 1 },
  cardTitle: { fontSize: 20, fontWeight: "900" },
  cardSub: { fontSize: 12.5, fontWeight: "700", marginTop: 1 },
  progressTrack: {
    height: 14,
    borderRadius: 9999,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 9999,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: "800",
    marginTop: -6,
  },
  tileRow: {
    flexDirection: "row",
    gap: 8,
  },
  tile: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 16,
    paddingVertical: 10,
    alignItems: "center",
  },
  tileVal: {
    fontSize: 18,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  tileLbl: {
    fontSize: 10.5,
    fontWeight: "800",
    marginTop: 2,
  },
  xpBar: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 8,
    alignItems: "center",
  },
  xpText: {
    fontSize: 13.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  statusText: {
    fontSize: 12.5,
    fontWeight: "800",
    textAlign: "center",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    color: "#0B2000",
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  shareBtnText: {
    color: "#002336",
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  closeBtn: {
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  closeText: {
    fontSize: 13,
    fontWeight: "800",
  },
  pointer: {
    cursor: "pointer" as "auto",
  },
});
