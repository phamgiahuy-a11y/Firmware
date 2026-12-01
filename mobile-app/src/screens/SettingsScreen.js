import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Switch,
  ScrollView,
  Modal,
  TextInput,
  Alert,
} from "react-native";
import { COLORS } from "../theme";
import { formatDurationLabel, formatSensitivityLabel } from "../utils/format";
import { checkServerHealth } from "../services/apiClient";

const HOLD_OPTIONS = [5, 10, 30, 60, 180];
const SENSITIVITY_OPTIONS = [
  { key: "low", label: "Thấp" },
  { key: "medium", label: "Trung bình" },
  { key: "high", label: "Cao" },
];

export default function SettingsScreen({
  state,
  config,
  onUpdateSettings,
  onSaveConfig,
  onSimulateMotion,
  deviceModalOpen,
  setDeviceModalOpen,
}) {
  const settings = state?.settings || {
    holdSeconds: 10,
    sensitivity: "medium",
    darkOnly: false,
    notifications: false,
  };

  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [sensModalOpen, setSensModalOpen] = useState(false);

  const [apiUrlInput, setApiUrlInput] = useState(config.apiUrl);
  const [deviceIdInput, setDeviceIdInput] = useState(config.deviceId);
  const [locationInput, setLocationInput] = useState(
    state?.location || "Phòng khách"
  );
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setApiUrlInput(config.apiUrl);
    setDeviceIdInput(config.deviceId);
    if (state?.location) setLocationInput(state.location);
  }, [config.apiUrl, config.deviceId, state?.location, deviceModalOpen]);

  const handleTestConnection = async () => {
    setChecking(true);
    try {
      const res = await checkServerHealth(apiUrlInput);
      Alert.alert(
        "Kết nối thành công",
        `Cloud API hoạt động bình thường (${res.service || "OK"}).`
      );
    } catch (err) {
      Alert.alert("Lỗi kết nối", err.message || "Không thể kết nối server.");
    } finally {
      setChecking(false);
    }
  };

  const handleSaveDevice = async () => {
    await onSaveConfig({
      apiUrl: apiUrlInput,
      deviceId: deviceIdInput,
    });
    if (locationInput.trim()) {
      await onUpdateSettings({ location: locationInput.trim() });
    }
    setDeviceModalOpen(false);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Cài đặt</Text>

      {/* Thời gian giữ đèn */}
      <TouchableOpacity
        style={styles.card}
        onPress={() => setHoldModalOpen(true)}
        activeOpacity={0.75}
      >
        <View style={styles.cardLeft}>
          <Text style={styles.cardTitle}>Thời gian giữ đèn</Text>
          <Text style={styles.cardSub}>Đèn sáng sau khi hết chuyển động</Text>
        </View>
        <Text style={styles.cardValue}>
          {formatDurationLabel(settings.holdSeconds)}
        </Text>
      </TouchableOpacity>

      {/* Độ nhạy */}
      <TouchableOpacity
        style={styles.card}
        onPress={() => setSensModalOpen(true)}
        activeOpacity={0.75}
      >
        <View style={styles.cardLeft}>
          <Text style={styles.cardTitle}>Độ nhạy</Text>
          <Text style={styles.cardSub}>Khoảng cách phát hiện</Text>
        </View>
        <Text style={styles.cardValue}>
          {formatSensitivityLabel(settings.sensitivity)}
        </Text>
      </TouchableOpacity>

      {/* Chỉ sáng khi trời tối */}
      <View style={styles.card}>
        <View style={styles.cardLeft}>
          <Text style={styles.cardTitle}>Chỉ sáng khi trời tối</Text>
          <Text style={styles.cardSub}>Cần cảm biến ánh sáng</Text>
        </View>
        <Switch
          value={Boolean(settings.darkOnly)}
          onValueChange={(val) => onUpdateSettings({ darkOnly: val })}
          trackColor={{ false: "#353B48", true: COLORS.amber }}
          thumbColor="#FFFFFF"
        />
      </View>

      {/* Thông báo */}
      <View style={styles.card}>
        <View style={styles.cardLeft}>
          <Text style={styles.cardTitle}>Thông báo</Text>
          <Text style={styles.cardSub}>
            Báo về điện thoại khi có chuyển động
          </Text>
        </View>
        <Switch
          value={Boolean(settings.notifications)}
          onValueChange={(val) => onUpdateSettings({ notifications: val })}
          trackColor={{ false: "#353B48", true: COLORS.amber }}
          thumbColor="#FFFFFF"
        />
      </View>

      {/* Thiết bị */}
      <TouchableOpacity
        style={styles.card}
        onPress={() => setDeviceModalOpen(true)}
        activeOpacity={0.75}
      >
        <View style={styles.cardLeft}>
          <Text style={styles.cardTitle}>Thiết bị</Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            {state?.deviceName || "ESP32 qua WiFi"} · {config.apiUrl}
          </Text>
        </View>
        <Text style={styles.cardValue}>Đổi</Text>
      </TouchableOpacity>

      {/* Nút test nhanh giả lập chuyển động */}
      <TouchableOpacity
        style={styles.simulateBtn}
        onPress={onSimulateMotion}
        activeOpacity={0.8}
      >
        <Text style={styles.simulateBtnText}>
          Giả lập chuyển động (Test Cloud API)
        </Text>
      </TouchableOpacity>

      {/* Modal chọn thời gian giữ đèn */}
      <Modal
        visible={holdModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHoldModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Thời gian giữ đèn</Text>
            {HOLD_OPTIONS.map((sec) => {
              const selected = settings.holdSeconds === sec;
              return (
                <TouchableOpacity
                  key={sec}
                  style={[
                    styles.optionRow,
                    selected && styles.optionRowSelected,
                  ]}
                  onPress={() => {
                    onUpdateSettings({ holdSeconds: sec });
                    setHoldModalOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      selected && styles.optionTextSelected,
                    ]}
                  >
                    {formatDurationLabel(sec)}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => setHoldModalOpen(false)}
            >
              <Text style={styles.closeBtnText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal chọn độ nhạy */}
      <Modal
        visible={sensModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSensModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Độ nhạy cảm biến</Text>
            {SENSITIVITY_OPTIONS.map((opt) => {
              const selected = settings.sensitivity === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.optionRow,
                    selected && styles.optionRowSelected,
                  ]}
                  onPress={() => {
                    onUpdateSettings({ sensitivity: opt.key });
                    setSensModalOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      selected && styles.optionTextSelected,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => setSensModalOpen(false)}
            >
              <Text style={styles.closeBtnText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal cấu hình Cloud API & thiết bị */}
      <Modal
        visible={deviceModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDeviceModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cấu hình Cloud API & Thiết bị</Text>

            <Text style={styles.inputLabel}>Link Cloud API</Text>
            <TextInput
              style={styles.input}
              value={apiUrlInput}
              onChangeText={setApiUrlInput}
              placeholder="https://smart-pir-light-api.onrender.com"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.inputLabel}>Mã thiết bị (Device ID)</Text>
            <TextInput
              style={styles.input}
              value={deviceIdInput}
              onChangeText={setDeviceIdInput}
              placeholder="esp32-living-room"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.inputLabel}>Vị trí lắp đặt</Text>
            <TextInput
              style={styles.input}
              value={locationInput}
              onChangeText={setLocationInput}
              placeholder="Phòng khách"
              placeholderTextColor={COLORS.textMuted}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={handleTestConnection}
                disabled={checking}
              >
                <Text style={styles.secondaryBtnText}>
                  {checking ? "Đang thử..." : "Kiểm tra API"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleSaveDevice}
              >
                <Text style={styles.primaryBtnText}>Lưu cấu hình</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => setDeviceModalOpen(false)}
            >
              <Text style={styles.closeBtnText}>Hủy</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: "700",
    marginBottom: 18,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 12,
    gap: 12,
  },
  cardLeft: {
    flex: 1,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 3,
  },
  cardSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  cardValue: {
    color: COLORS.amber,
    fontSize: 14,
    fontWeight: "700",
  },
  simulateBtn: {
    marginTop: 8,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  simulateBtnText: {
    color: COLORS.amber,
    fontSize: 14,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 14,
  },
  optionRow: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceElevated,
    marginBottom: 8,
  },
  optionRowSelected: {
    backgroundColor: COLORS.amber,
  },
  optionText: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  optionTextSelected: {
    color: COLORS.amberDark,
    fontWeight: "700",
  },
  inputLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    color: COLORS.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  secondaryBtnText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: COLORS.amber,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryBtnText: {
    color: COLORS.amberDark,
    fontSize: 14,
    fontWeight: "700",
  },
  closeBtn: {
    marginTop: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  closeBtnText: {
    color: COLORS.textSecondary,
    fontSize: 14,
  },
});
