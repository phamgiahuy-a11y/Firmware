import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../theme";
import { formatTimeHHMM } from "../utils/format";

const MODES = [
  { key: "auto", label: "Tự động" },
  { key: "on", label: "Luôn bật" },
  { key: "off", label: "Tắt" },
];

export default function HomeScreen({
  state,
  loading,
  error,
  onRefresh,
  onChangeMode,
  onOpenDeviceConfig,
}) {
  const isOnline = Boolean(state?.isOnline);
  const ledOn = Boolean(state?.ledOn);
  const currentMode = state?.mode || "auto";
  const lastTime = formatTimeHHMM(state?.lastMotionAt);
  const todayCount = state?.todayCount ?? 0;
  const location = state?.location || "Phòng khách";

  const statusSubtitle = state?.lastMotionAt
    ? `Phát hiện chuyển động lúc ${lastTime}`
    : "Chưa phát hiện chuyển động";

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={onRefresh}
          tintColor={COLORS.amber}
        />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Đèn cảm biến</Text>
        <TouchableOpacity style={styles.statusPill} onPress={onOpenDeviceConfig}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isOnline ? COLORS.green : COLORS.red },
            ]}
          />
          <Text style={styles.statusText}>
            {isOnline ? "ESP32 trực tuyến" : "ESP32 ngoại tuyến"}
          </Text>
        </TouchableOpacity>
      </View>

      {error ? (
        <TouchableOpacity style={styles.errorBanner} onPress={onOpenDeviceConfig}>
          <Ionicons name="warning-outline" size={16} color={COLORS.amber} />
          <Text style={styles.errorText}>
            Không kết nối được Cloud API ({error}). Chạm để cấu hình.
          </Text>
        </TouchableOpacity>
      ) : null}

      {/* Hero Bulb Card */}
      <View style={styles.heroCard}>
        <View
          style={[
            styles.bulbOuterGlow,
            ledOn ? styles.bulbGlowActive : styles.bulbGlowIdle,
          ]}
        >
          <View
            style={[
              styles.bulbCircle,
              ledOn ? styles.bulbCircleActive : styles.bulbCircleIdle,
            ]}
          >
            <Ionicons
              name={ledOn ? "bulb-outline" : "bulb-outline"}
              size={54}
              color={ledOn ? COLORS.amberDark : COLORS.textMuted}
            />
          </View>
        </View>

        <Text style={styles.heroTitle}>
          {ledOn ? "Đèn đang sáng" : "Đèn đang tắt"}
        </Text>
        <Text style={styles.heroSubtitle}>{statusSubtitle}</Text>
      </View>

      {/* Mode Selector */}
      <Text style={styles.sectionLabel}>Chế độ</Text>
      <View style={styles.modeBar}>
        {MODES.map((item) => {
          const active = currentMode === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={[styles.modeBtn, active && styles.modeBtnActive]}
              onPress={() => onChangeMode(item.key)}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  active && styles.modeBtnTextActive,
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Stats Row */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Hôm nay</Text>
          <Text style={styles.statValue}>{todayCount}</Text>
          <Text style={styles.statSub}>lần chuyển động</Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Lần gần nhất</Text>
          <Text style={styles.statValue}>{lastTime}</Text>
          <Text style={styles.statSub}>{location}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    padding: 20,
    paddingBottom: 32,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: "700",
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(245, 184, 61, 0.12)",
    borderColor: "rgba(245, 184, 61, 0.35)",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: COLORS.amber,
    fontSize: 12,
    flex: 1,
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: "center",
    marginBottom: 20,
  },
  bulbOuterGlow: {
    width: 136,
    height: 136,
    borderRadius: 68,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  bulbGlowActive: {
    backgroundColor: COLORS.amberGlow,
  },
  bulbGlowIdle: {
    backgroundColor: "rgba(255, 255, 255, 0.03)",
  },
  bulbCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  bulbCircleActive: {
    backgroundColor: COLORS.amber,
  },
  bulbCircleIdle: {
    backgroundColor: COLORS.surfaceElevated,
  },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 6,
  },
  heroSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  sectionLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    marginBottom: 10,
  },
  modeBar: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
    marginBottom: 18,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  modeBtnActive: {
    backgroundColor: COLORS.amber,
  },
  modeBtnText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  modeBtnTextActive: {
    color: COLORS.amberDark,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  statLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginBottom: 10,
  },
  statValue: {
    color: COLORS.textPrimary,
    fontSize: 28,
    fontWeight: "700",
    marginBottom: 4,
  },
  statSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
});
