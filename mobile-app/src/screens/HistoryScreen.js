import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
} from "react-native";
import { COLORS } from "../theme";
import {
  formatTimeHHMM,
  formatDateShort,
  formatDurationLabel,
} from "../utils/format";

export default function HistoryScreen({
  events,
  range,
  loading,
  onChangeRange,
  onRefresh,
  onClearHistory,
}) {
  const renderItem = ({ item }) => {
    const timeStr = formatTimeHHMM(item.timestamp);
    const dateStr = range === "7days" ? formatDateShort(item.timestamp) : "";
    const durationText = formatDurationLabel(item.durationSeconds);

    return (
      <View style={styles.card}>
        <View style={styles.timeCol}>
          <Text style={styles.timeText}>{timeStr}</Text>
          {dateStr ? <Text style={styles.dateText}>{dateStr}</Text> : null}
        </View>
        <View style={styles.infoCol}>
          <Text style={styles.eventTitle}>Có chuyển động</Text>
          <Text style={styles.eventSub}>Đèn sáng {durationText}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Lịch sử</Text>
        {events.length > 0 ? (
          <TouchableOpacity onPress={onClearHistory}>
            <Text style={styles.clearText}>Xóa tất cả</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[
            styles.filterPill,
            range === "today" && styles.filterPillActive,
          ]}
          onPress={() => onChangeRange("today")}
        >
          <Text
            style={[
              styles.filterText,
              range === "today" && styles.filterTextActive,
            ]}
          >
            Hôm nay
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.filterPill,
            range === "7days" && styles.filterPillActive,
          ]}
          onPress={() => onChangeRange("7days")}
        >
          <Text
            style={[
              styles.filterText,
              range === "7days" && styles.filterTextActive,
            ]}
          >
            7 ngày
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={events}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={
          events.length === 0 ? styles.emptyContainer : styles.listContent
        }
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={onRefresh}
            tintColor={COLORS.amber}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Chưa có dữ liệu</Text>
            <Text style={styles.emptySub}>
              Khi cảm biến phát hiện chuyển động, lịch sử sẽ hiển thị tại đây.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: "700",
  },
  clearText: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  filterRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  filterPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: {
    backgroundColor: COLORS.amber,
    borderColor: COLORS.amber,
  },
  filterText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  filterTextActive: {
    color: COLORS.amberDark,
    fontWeight: "700",
  },
  listContent: {
    paddingBottom: 24,
    gap: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  timeCol: {
    width: 68,
  },
  timeText: {
    color: COLORS.amber,
    fontSize: 16,
    fontWeight: "700",
  },
  dateText: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  infoCol: {
    flex: 1,
  },
  eventTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 3,
  },
  eventSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: "center",
  },
  emptyBox: {
    alignItems: "center",
    paddingHorizontal: 24,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 6,
  },
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
});
