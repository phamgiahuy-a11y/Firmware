import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  StatusBar,
  Platform,
} from "react-native";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { COLORS } from "./src/theme";
import {
  DEFAULT_CONFIG,
  loadConfig,
  saveConfig,
  fetchDeviceState,
  updateDeviceMode,
  updateDeviceSettings,
  fetchDeviceHistory,
  clearDeviceHistory,
  simulateMotionEvent,
} from "./src/services/apiClient";
import HomeScreen from "./src/screens/HomeScreen";
import HistoryScreen from "./src/screens/HistoryScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import { formatTimeHHMM } from "./src/utils/format";

const TABS = [
  { key: "home", label: "Trang chủ" },
  { key: "history", label: "Lịch sử" },
  { key: "settings", label: "Cài đặt" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("home");
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [configReady, setConfigReady] = useState(false);

  const [deviceState, setDeviceState] = useState(null);
  const [historyEvents, setHistoryEvents] = useState([]);
  const [historyRange, setHistoryRange] = useState("today");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);

  const lastKnownMotionRef = useRef(null);

  useEffect(() => {
    loadConfig().then((loaded) => {
      setConfig(loaded);
      setConfigReady(true);
    });
  }, []);

  const syncAll = useCallback(
    async (silent = true) => {
      if (!configReady) return;
      if (!silent) setLoading(true);
      try {
        const [nextState, historyRes] = await Promise.all([
          fetchDeviceState(config),
          fetchDeviceHistory(config, historyRange),
        ]);

        if (
          nextState?.settings?.notifications &&
          lastKnownMotionRef.current &&
          nextState.lastMotionAt &&
          nextState.lastMotionAt !== lastKnownMotionRef.current
        ) {
          Alert.alert(
            "Phát hiện chuyển động",
            `${nextState.location || "Phòng khách"} lúc ${formatTimeHHMM(
              nextState.lastMotionAt
            )}`
          );
        }
        if (nextState?.lastMotionAt) {
          lastKnownMotionRef.current = nextState.lastMotionAt;
        }

        setDeviceState(nextState);
        setHistoryEvents(historyRes.events || []);
        setError(null);
      } catch (err) {
        setError(err.message || "Lỗi kết nối");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [config, configReady, historyRange]
  );

  useEffect(() => {
    if (!configReady) return;
    syncAll(false);
    const timer = setInterval(() => {
      syncAll(true);
    }, 2000);
    return () => clearInterval(timer);
  }, [configReady, syncAll]);

  const handleChangeMode = async (mode) => {
    setDeviceState((prev) =>
      prev
        ? {
            ...prev,
            mode,
            ledOn: mode === "on" ? true : mode === "off" ? false : prev.ledOn,
          }
        : prev
    );
    try {
      const res = await updateDeviceMode(config, mode);
      if (res.state) setDeviceState(res.state);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdateSettings = async (patch) => {
    setDeviceState((prev) =>
      prev
        ? {
            ...prev,
            location: patch.location ?? prev.location,
            settings: { ...prev.settings, ...patch },
          }
        : prev
    );
    try {
      const res = await updateDeviceSettings(config, patch);
      if (res.state) setDeviceState(res.state);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveConfig = async (nextConfig) => {
    const saved = await saveConfig(nextConfig);
    setConfig(saved);
  };

  const handleClearHistory = async () => {
    try {
      await clearDeviceHistory(config);
      await syncAll(false);
    } catch (err) {
      Alert.alert("Lỗi", err.message);
    }
  };

  const handleSimulateMotion = async () => {
    try {
      const res = await simulateMotionEvent(config);
      if (res.state) setDeviceState(res.state);
      await syncAll(false);
      Alert.alert("Đã gửi giả lập", "Đã ghi nhận 1 lần chuyển động mới.");
    } catch (err) {
      Alert.alert("Lỗi kết nối", err.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ExpoStatusBar style="light" />
      <View style={styles.body}>
        {activeTab === "home" && (
          <HomeScreen
            state={deviceState}
            loading={loading}
            error={error}
            onRefresh={() => syncAll(false)}
            onChangeMode={handleChangeMode}
            onOpenDeviceConfig={() => {
              setActiveTab("settings");
              setDeviceModalOpen(true);
            }}
          />
        )}

        {activeTab === "history" && (
          <HistoryScreen
            events={historyEvents}
            range={historyRange}
            loading={loading}
            onChangeRange={(r) => setHistoryRange(r)}
            onRefresh={() => syncAll(false)}
            onClearHistory={handleClearHistory}
          />
        )}

        {activeTab === "settings" && (
          <SettingsScreen
            state={deviceState}
            config={config}
            onUpdateSettings={handleUpdateSettings}
            onSaveConfig={handleSaveConfig}
            onSimulateMotion={handleSimulateMotion}
            deviceModalOpen={deviceModalOpen}
            setDeviceModalOpen={setDeviceModalOpen}
          />
        )}
      </View>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabItem, active && styles.tabItemActive]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0,
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#16191E",
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
  },
  tabItemActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  tabText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  tabTextActive: {
    color: COLORS.amber,
    fontWeight: "700",
  },
});
