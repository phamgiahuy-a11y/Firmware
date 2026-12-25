import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Switch,
  SafeAreaView,
  RefreshControl,
  Modal,
  TextInput,
  Vibration,
  StatusBar,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const DEFAULT_API_URL = 'http://192.168.1.12:3000';
const DEFAULT_DEVICE_ID = 'esp32-living-room';

const SEVERITY_COLORS = {
  danger: '#EF4444',
  warning: '#F59E0B',
  success: '#10B981',
  info: '#38BDF8',
};

const WEATHER_THEMES = {
  Sunny: {
    label: 'Trời Nắng',
    subtitle: 'Quang đãng • Ít mây',
    icon: 'sunny',
    iconColor: '#FDE047',
    cardBg: '#0369A1',
    cardBorder: '#38BDF8',
    pillBg: 'rgba(250, 204, 21, 0.22)',
    adviceTitle: 'Gợi ý hôm nay',
    advice:
      'Thời tiết nắng ráo, ánh sáng tốt. Thích hợp mở cửa thông gió, phơi đồ và tắt đèn chiếu sáng ban ngày.',
  },
  Cloudy: {
    label: 'Nhiều Mây',
    subtitle: 'Dịu mát • Âm u nhẹ',
    icon: 'partly-sunny',
    iconColor: '#E2E8F0',
    cardBg: '#334155',
    cardBorder: '#64748B',
    pillBg: 'rgba(148, 163, 184, 0.24)',
    adviceTitle: 'Gợi ý hôm nay',
    advice:
      'Trời nhiều mây và mát mẻ. Nên để đèn ở chế độ TỰ ĐỘNG để tự bật nếu trời tối dần.',
  },
  Rainy: {
    label: 'Có Mưa',
    subtitle: 'Độ ẩm cao • Khả năng mưa',
    icon: 'rainy',
    iconColor: '#7DD3FC',
    cardBg: '#1E3A8A',
    cardBorder: '#60A5FA',
    pillBg: 'rgba(56, 189, 248, 0.22)',
    adviceTitle: 'Cảnh báo thời tiết',
    advice:
      'Độ ẩm không khí cao, mô hình AI dự báo có mưa. Nhớ đóng cửa sổ, thu quần áo và mang theo áo mưa khi ra ngoài.',
  },
  Unknown: {
    label: 'Đang phân tích',
    subtitle: 'Chờ dữ liệu cảm biến DHT11',
    icon: 'cloud-outline',
    iconColor: '#94A3B8',
    cardBg: '#1E293B',
    cardBorder: '#334155',
    pillBg: 'rgba(148, 163, 184, 0.16)',
    adviceTitle: 'Trạng thái mô hình AI',
    advice: 'Chưa đủ dữ liệu nhiệt độ và độ ẩm từ DHT11 để dự báo.',
  },
};

function formatTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatShortTime(isoString) {
  if (!isoString) return '--:--';
  const d = new Date(isoString);
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function calcHeatIndex(t, h) {
  if (typeof t !== 'number' || typeof h !== 'number') return null;
  // Simple apparent temperature approximation
  return t + 0.33 * ((h / 100) * 6.105 * Math.exp((17.27 * t) / (237.7 + t))) - 4.0;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'weather' | 'logs'

  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);
  const [deviceId, setDeviceId] = useState(DEFAULT_DEVICE_ID);
  const [draftUrl, setDraftUrl] = useState(DEFAULT_API_URL);
  const [draftDeviceId, setDraftDeviceId] = useState(DEFAULT_DEVICE_ID);

  const [serverOk, setServerOk] = useState(false);
  const [espOnline, setEspOnline] = useState(false);
  const [isSimulated, setIsSimulated] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);

  const [mode, setMode] = useState('auto');
  const [buzzerEnabled, setBuzzerEnabled] = useState(true);
  const [telemetry, setTelemetry] = useState({
    motionDetected: false,
    ledOn: false,
    buzzerOn: false,
    temperature: null,
    humidity: null,
    ldrValue: 0,
    lightPercent: 0,
    isDark: false,
    overheat: false,
    fire: false,
    weather: 'Unknown',
    ip: '--',
  });
  const [weatherHistory, setWeatherHistory] = useState([]);
  const [events, setEvents] = useState([]);

  const prevFireRef = useRef(false);
  const prevOverheatRef = useRef(false);

  const fetchState = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(`${apiUrl}/api/devices/${deviceId}`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      setServerOk(true);
      setEspOnline(Boolean(data.online));
      setIsSimulated(Boolean(data.isSimulated));
      if (data.mode) setMode(data.mode);
      if (typeof data.buzzerEnabled === 'boolean') {
        setBuzzerEnabled(data.buzzerEnabled);
      }
      if (data.telemetry) {
        setTelemetry(data.telemetry);
        if (data.telemetry.fire && !prevFireRef.current) {
          Vibration.vibrate([0, 400, 200, 400, 200, 400]);
        } else if (data.telemetry.overheat && !prevOverheatRef.current) {
          Vibration.vibrate([0, 300, 150, 300]);
        }
        prevFireRef.current = Boolean(data.telemetry.fire);
        prevOverheatRef.current = Boolean(data.telemetry.overheat);
      }
      if (Array.isArray(data.weatherHistory)) {
        setWeatherHistory(data.weatherHistory);
      }
      if (Array.isArray(data.events)) {
        setEvents(data.events);
      }
    } catch (err) {
      setServerOk(false);
      setEspOnline(false);
    }
  }, [apiUrl, deviceId]);

  useEffect(() => {
    fetchState();
    const timer = setInterval(fetchState, 1200);
    return () => clearInterval(timer);
  }, [fetchState]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchState();
    setRefreshing(false);
  };

  const sendControl = async (payload) => {
    try {
      const res = await fetch(`${apiUrl}/api/devices/${deviceId}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.mode) setMode(data.mode);
        if (typeof data.buzzerEnabled === 'boolean') {
          setBuzzerEnabled(data.buzzerEnabled);
        }
        if (data.telemetry) setTelemetry(data.telemetry);
        fetchState();
      }
    } catch (e) {
      setServerOk(false);
    }
  };

  const sendSimulate = async (action) => {
    try {
      await fetch(`${apiUrl}/api/devices/${deviceId}/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      fetchState();
    } catch (e) {
      setServerOk(false);
    }
  };

  const clearEvents = async () => {
    try {
      await fetch(`${apiUrl}/api/devices/${deviceId}/events`, {
        method: 'DELETE',
      });
      setEvents([]);
    } catch (e) {
      // ignore
    }
  };

  const tempVal = telemetry.temperature;
  const humVal = telemetry.humidity;
  const isHot = telemetry.overheat || (typeof tempVal === 'number' && tempVal >= 45);
  const weatherKey = WEATHER_THEMES[telemetry.weather] ? telemetry.weather : 'Unknown';
  const weatherTheme = WEATHER_THEMES[weatherKey];
  const feelsLike = calcHeatIndex(tempVal, humVal);

  const connectionBadge = !serverOk
    ? { text: 'Mất kết nối', color: '#EF4444', bg: 'rgba(239,68,68,0.16)' }
    : espOnline
    ? { text: 'ESP32 Online', color: '#10B981', bg: 'rgba(16,185,129,0.16)' }
    : isSimulated
    ? { text: 'Chế độ Demo', color: '#F59E0B', bg: 'rgba(245,158,11,0.16)' }
    : { text: 'Chờ ESP32...', color: '#38BDF8', bg: 'rgba(56,189,248,0.16)' };

  const renderHomeTab = () => (
    <>
      {/* Priority Alert Banners */}
      {telemetry.fire && (
        <View style={[styles.alertBanner, styles.alertFire]}>
          <View style={styles.alertIconWrap}>
            <Ionicons name="flame" size={28} color="#FFFFFF" />
          </View>
          <View style={styles.alertTextWrap}>
            <Text style={styles.alertTitle}>CẢNH BÁO CHÁY KHẨN CẤP!</Text>
            <Text style={styles.alertDesc}>
              Cảm biến lửa phát hiện có cháy. Còi và đèn đỏ đang kích hoạt!
            </Text>
          </View>
        </View>
      )}

      {isHot && (
        <View style={[styles.alertBanner, styles.alertHeat]}>
          <View style={styles.alertIconWrap}>
            <Ionicons name="thermometer" size={26} color="#FFFFFF" />
          </View>
          <View style={styles.alertTextWrap}>
            <Text style={styles.alertTitle}>CẢNH BÁO NHIỆT ĐỘ CAO!</Text>
            <Text style={styles.alertDesc}>
              Nhiệt độ hiện tại {tempVal !== null ? `${tempVal.toFixed(1)}°C` : 'cao'} vượt ngưỡng an toàn (45°C).
            </Text>
          </View>
        </View>
      )}

      {telemetry.motionDetected && (
        <View style={[styles.alertBanner, styles.alertMotion]}>
          <View style={styles.alertIconWrap}>
            <Ionicons name="walk" size={26} color="#FFFFFF" />
          </View>
          <View style={styles.alertTextWrap}>
            <Text style={styles.alertTitle}>PHÁT HIỆN CHUYỂN ĐỘNG</Text>
            <Text style={styles.alertDesc}>
              Cảm biến PIR đang ghi nhận có người di chuyển trong phòng.
            </Text>
          </View>
        </View>
      )}

      {/* AI Weather Mini Summary Card (Tap to open Weather Forecast tab) */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setActiveTab('weather')}
        style={[
          styles.weatherMiniCard,
          { backgroundColor: weatherTheme.cardBg, borderColor: weatherTheme.cardBorder },
        ]}
      >
        <View style={styles.weatherMiniLeft}>
          <Ionicons name={weatherTheme.icon} size={42} color={weatherTheme.iconColor} />
          <View>
            <View style={styles.weatherMiniBadge}>
              <Ionicons name="sparkles" size={11} color="#FDE047" />
              <Text style={styles.weatherMiniBadgeText}>AI DỰ BÁO THỜI TIẾT</Text>
            </View>
            <Text style={styles.weatherMiniTitle}>{weatherTheme.label}</Text>
            <Text style={styles.weatherMiniSub}>{weatherTheme.subtitle}</Text>
          </View>
        </View>
        <View style={styles.weatherMiniRight}>
          <Text style={styles.weatherMiniTemp}>
            {typeof tempVal === 'number' ? `${tempVal.toFixed(0)}°` : '--°'}
          </Text>
          <Text style={styles.weatherMiniMore}>Chi tiết ›</Text>
        </View>
      </TouchableOpacity>

      {/* Light Control Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleRow}>
            <View
              style={[
                styles.circleIcon,
                {
                  backgroundColor: telemetry.ledOn
                    ? 'rgba(250,204,21,0.2)'
                    : 'rgba(148,163,184,0.12)',
                },
              ]}
            >
              <Ionicons
                name={telemetry.ledOn ? 'bulb' : 'bulb-outline'}
                size={24}
                color={telemetry.ledOn ? '#FACC15' : '#94A3B8'}
              />
            </View>
            <View>
              <Text style={styles.cardTitle}>Đèn Chiếu Sáng</Text>
              <Text style={styles.cardSub}>
                {telemetry.ledOn ? 'Đèn đang BẬT' : 'Đèn đang TẮT'} • Chế độ {mode.toUpperCase()}
              </Text>
            </View>
          </View>
          <Switch
            value={telemetry.ledOn}
            onValueChange={(val) => sendControl({ mode: val ? 'on' : 'off' })}
            trackColor={{ false: '#334155', true: '#EAB308' }}
            thumbColor={telemetry.ledOn ? '#FEF08A' : '#CBD5E1'}
          />
        </View>

        <View style={styles.modeRow}>
          {[
            { key: 'auto', label: 'TỰ ĐỘNG', icon: 'sunny-outline' },
            { key: 'on', label: 'BẬT ĐÈN', icon: 'power' },
            { key: 'off', label: 'TẮT ĐÈN', icon: 'moon-outline' },
          ].map((item) => {
            const active = mode === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.modeBtn, active && styles.modeBtnActive]}
                onPress={() => sendControl({ mode: item.key })}
              >
                <Ionicons
                  name={item.icon}
                  size={16}
                  color={active ? '#0F172A' : '#94A3B8'}
                />
                <Text style={[styles.modeBtnText, active && styles.modeBtnTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.ldrBox}>
          <View style={styles.ldrLabelRow}>
            <Text style={styles.ldrLabel}>
              Cảm biến ánh sáng (LDR):{' '}
              <Text
                style={{
                  color: telemetry.isDark ? '#818CF8' : '#FACC15',
                  fontWeight: '700',
                }}
              >
                {telemetry.isDark ? 'Trời tối' : 'Trời sáng'}
              </Text>
            </Text>
            <Text style={styles.ldrValue}>{telemetry.lightPercent}%</Text>
          </View>
          <View style={styles.progressBg}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.min(100, Math.max(0, telemetry.lightPercent))}%`,
                  backgroundColor: telemetry.isDark ? '#6366F1' : '#FACC15',
                },
              ]}
            />
          </View>
        </View>
      </View>

      {/* Temperature & Humidity Grid */}
      <View style={styles.gridRow}>
        <View style={[styles.card, styles.gridCard, isHot && styles.cardDangerBorder]}>
          <View style={styles.metricTop}>
            <Ionicons
              name="thermometer-outline"
              size={22}
              color={isHot ? '#EF4444' : '#FB923C'}
            />
            <Text style={styles.metricLabel}>Nhiệt độ</Text>
          </View>
          <Text style={[styles.metricValue, isHot && { color: '#EF4444' }]}>
            {typeof tempVal === 'number' ? `${tempVal.toFixed(1)}°C` : '--.-°C'}
          </Text>
          <Text style={styles.metricNote}>
            {isHot ? 'Quá nhiệt (>=45°C)' : 'Mức bình thường'}
          </Text>
        </View>

        <View style={[styles.card, styles.gridCard]}>
          <View style={styles.metricTop}>
            <Ionicons name="water-outline" size={22} color="#38BDF8" />
            <Text style={styles.metricLabel}>Độ ẩm</Text>
          </View>
          <Text style={styles.metricValue}>
            {typeof humVal === 'number' ? `${humVal.toFixed(0)}%` : '--%'}
          </Text>
          <Text style={styles.metricNote}>Cảm biến DHT11</Text>
        </View>
      </View>

      {/* Safety & Security Sensors */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>An Ninh & Cảnh Báo</Text>

        <View style={styles.sensorRow}>
          <View style={styles.sensorLeft}>
            <View
              style={[
                styles.smallIcon,
                {
                  backgroundColor: telemetry.fire
                    ? 'rgba(239,68,68,0.2)'
                    : 'rgba(16,185,129,0.15)',
                },
              ]}
            >
              <Ionicons
                name="flame-outline"
                size={20}
                color={telemetry.fire ? '#EF4444' : '#10B981'}
              />
            </View>
            <View>
              <Text style={styles.sensorName}>Cảm biến Cháy (GPIO 33)</Text>
              <Text style={styles.sensorSub}>Giám sát tia lửa liên tục</Text>
            </View>
          </View>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: telemetry.fire
                  ? 'rgba(239,68,68,0.2)'
                  : 'rgba(16,185,129,0.15)',
              },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: telemetry.fire ? '#EF4444' : '#10B981' },
              ]}
            >
              {telemetry.fire ? 'CÓ LỬA!' : 'An toàn'}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.sensorRow}>
          <View style={styles.sensorLeft}>
            <View
              style={[
                styles.smallIcon,
                {
                  backgroundColor: telemetry.motionDetected
                    ? 'rgba(245,158,11,0.2)'
                    : 'rgba(148,163,184,0.12)',
                },
              ]}
            >
              <Ionicons
                name="walk-outline"
                size={20}
                color={telemetry.motionDetected ? '#F59E0B' : '#94A3B8'}
              />
            </View>
            <View>
              <Text style={styles.sensorName}>Chuyển động PIR (GPIO 32)</Text>
              <Text style={styles.sensorSub}>Báo cáo khi có người di chuyển</Text>
            </View>
          </View>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: telemetry.motionDetected
                  ? 'rgba(245,158,11,0.2)'
                  : 'rgba(148,163,184,0.12)',
              },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: telemetry.motionDetected ? '#F59E0B' : '#94A3B8' },
              ]}
            >
              {telemetry.motionDetected ? 'Có chuyển động' : 'Yên tĩnh'}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.sensorRow}>
          <View style={styles.sensorLeft}>
            <View
              style={[
                styles.smallIcon,
                {
                  backgroundColor: telemetry.buzzerOn
                    ? 'rgba(239,68,68,0.2)'
                    : 'rgba(56,189,248,0.15)',
                },
              ]}
            >
              <Ionicons
                name={buzzerEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
                size={20}
                color={telemetry.buzzerOn ? '#EF4444' : '#38BDF8'}
              />
            </View>
            <View>
              <Text style={styles.sensorName}>Còi báo động (Buzzer)</Text>
              <Text style={styles.sensorSub}>
                {telemetry.buzzerOn
                  ? 'Còi đang kêu!'
                  : buzzerEnabled
                  ? 'Bật tiếng (Cháy luôn kêu)'
                  : 'Đã tắt tiếng (trừ báo cháy)'}
              </Text>
            </View>
          </View>
          <Switch
            value={buzzerEnabled}
            onValueChange={(val) => sendControl({ buzzerEnabled: val })}
            trackColor={{ false: '#334155', true: '#0EA5E9' }}
            thumbColor={buzzerEnabled ? '#BAE6FD' : '#CBD5E1'}
          />
        </View>
      </View>

      {/* Quick Demo / Test Controls */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Test Nhanh (Demo)</Text>
          <TouchableOpacity onPress={() => sendSimulate('reset')}>
            <Text style={styles.resetLink}>Đặt lại</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.demoGrid}>
          <TouchableOpacity
            style={[styles.demoBtn, telemetry.fire && styles.demoBtnDanger]}
            onPress={() => sendSimulate('toggle_fire')}
          >
            <Ionicons name="flame" size={16} color="#FCA5A5" />
            <Text style={styles.demoBtnText}>Test Cháy</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.demoBtn, isHot && styles.demoBtnWarn]}
            onPress={() => sendSimulate('toggle_overheat')}
          >
            <Ionicons name="thermometer" size={16} color="#FDBA74" />
            <Text style={styles.demoBtnText}>Test Quá Nhiệt</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.demoBtn, telemetry.motionDetected && styles.demoBtnWarn]}
            onPress={() => sendSimulate('toggle_motion')}
          >
            <Ionicons name="walk" size={16} color="#FDE047" />
            <Text style={styles.demoBtnText}>Test Chuyển Động</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.demoBtn, telemetry.isDark && styles.demoBtnInfo]}
            onPress={() => sendSimulate('toggle_dark')}
          >
            <Ionicons name="contrast" size={16} color="#93C5FD" />
            <Text style={styles.demoBtnText}>Test Sáng/Tối</Text>
          </TouchableOpacity>
        </View>
      </View>
    </>
  );

  const renderWeatherTab = () => (
    <>
      {/* Main Weather Forecast Hero Card */}
      <View
        style={[
          styles.weatherHero,
          { backgroundColor: weatherTheme.cardBg, borderColor: weatherTheme.cardBorder },
        ]}
      >
        <View style={styles.weatherHeroTop}>
          <View>
            <Text style={styles.weatherLocation}>Trạm Cảm Biến Phòng Khách</Text>
            <Text style={styles.weatherModelTag}>AI Decision Tree • weather_model.h</Text>
          </View>
          <View style={[styles.weatherPill, { backgroundColor: weatherTheme.pillBg }]}>
            <Ionicons name="sparkles" size={12} color="#FDE047" />
            <Text style={styles.weatherPillText}>AI Live</Text>
          </View>
        </View>

        <View style={styles.weatherCenter}>
          <Ionicons name={weatherTheme.icon} size={84} color={weatherTheme.iconColor} />
          <Text style={styles.weatherBigTemp}>
            {typeof tempVal === 'number' ? `${tempVal.toFixed(1)}°` : '--°'}
          </Text>
          <Text style={styles.weatherCondition}>{weatherTheme.label}</Text>
          <Text style={styles.weatherSubCondition}>{weatherTheme.subtitle}</Text>
        </View>

        {/* 3-Column Atmospheric Details */}
        <View style={styles.weatherStatsRow}>
          <View style={styles.weatherStatBox}>
            <Ionicons name="water" size={18} color="#BAE6FD" />
            <Text style={styles.weatherStatVal}>
              {typeof humVal === 'number' ? `${humVal.toFixed(0)}%` : '--%'}
            </Text>
            <Text style={styles.weatherStatLabel}>Độ ẩm</Text>
          </View>

          <View style={styles.weatherStatDivider} />

          <View style={styles.weatherStatBox}>
            <Ionicons name="sunny" size={18} color="#FDE047" />
            <Text style={styles.weatherStatVal}>{telemetry.lightPercent}%</Text>
            <Text style={styles.weatherStatLabel}>Ánh sáng</Text>
          </View>

          <View style={styles.weatherStatDivider} />

          <View style={styles.weatherStatBox}>
            <Ionicons name="thermometer" size={18} color="#FDBA74" />
            <Text style={styles.weatherStatVal}>
              {feelsLike !== null ? `${feelsLike.toFixed(1)}°` : '--°'}
            </Text>
            <Text style={styles.weatherStatLabel}>Cảm giác</Text>
          </View>
        </View>
      </View>

      {/* AI Advice Card */}
      <View style={styles.card}>
        <View style={styles.adviceHeader}>
          <Ionicons name="bulb-outline" size={20} color="#FACC15" />
          <Text style={styles.adviceTitle}>{weatherTheme.adviceTitle}</Text>
        </View>
        <Text style={styles.adviceText}>{weatherTheme.advice}</Text>
      </View>

      {/* Recent Weather Timeline (Like Hourly Forecast Strip) */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Diễn Biến Thời Tiết (AI)</Text>
          <Text style={styles.timelineCount}>{weatherHistory.length} mốc</Text>
        </View>

        {weatherHistory.length === 0 ? (
          <Text style={styles.emptyText}>Chưa có dữ liệu lịch sử thời tiết.</Text>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.timelineScroll}
          >
            {[...weatherHistory].reverse().map((item, idx) => {
              const tTheme = WEATHER_THEMES[item.weather] || WEATHER_THEMES.Unknown;
              return (
                <View
                  key={`${item.timestamp}-${idx}`}
                  style={[styles.timelineItem, idx === 0 && styles.timelineItemActive]}
                >
                  <Text style={styles.timelineTime}>
                    {idx === 0 ? 'Hiện tại' : formatShortTime(item.timestamp)}
                  </Text>
                  <Ionicons name={tTheme.icon} size={26} color={tTheme.iconColor} />
                  <Text style={styles.timelineTemp}>
                    {typeof item.temperature === 'number'
                      ? `${item.temperature.toFixed(1)}°`
                      : '--°'}
                  </Text>
                  <Text style={styles.timelineHum}>{item.humidity ?? '--'}%</Text>
                  <Text style={styles.timelineLabel}>{tTheme.label}</Text>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* AI Weather Demo / Test Card */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Mô Phỏng Mô Hình AI (Demo)</Text>
        <Text style={styles.cardSub}>
          Bấm nút bên dưới để thử nghiệm giao diện dự báo Nắng / Mây / Mưa theo đúng cây quyết định trong weather_model.h.
        </Text>
        <TouchableOpacity
          style={styles.weatherTestBtn}
          onPress={() => sendSimulate('cycle_weather')}
        >
          <Ionicons name="refresh" size={18} color="#0F172A" />
          <Text style={styles.weatherTestBtnText}>
            Đổi kịch bản Thời Tiết (Nắng → Mây → Mưa)
          </Text>
        </TouchableOpacity>
      </View>
    </>
  );

  const renderLogsTab = () => (
    <View style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>Nhật Ký Hoạt Động</Text>
        {events.length > 0 && (
          <TouchableOpacity onPress={clearEvents}>
            <Text style={styles.resetLink}>Xóa tất cả</Text>
          </TouchableOpacity>
        )}
      </View>

      {events.length === 0 ? (
        <Text style={styles.emptyText}>Chưa có sự kiện nào được ghi nhận.</Text>
      ) : (
        events.map((ev) => (
          <View key={ev.id} style={styles.eventItem}>
            <View
              style={[
                styles.eventDot,
                { backgroundColor: SEVERITY_COLORS[ev.severity] || '#38BDF8' },
              ]}
            />
            <View style={styles.eventBody}>
              <View style={styles.rowBetween}>
                <Text style={styles.eventTitle}>{ev.title}</Text>
                <Text style={styles.eventTime}>{formatTime(ev.timestamp)}</Text>
              </View>
              <Text style={styles.eventMsg}>{ev.message}</Text>
            </View>
          </View>
        ))
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#0B1120" />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerSubtitle}>SMART HOME • AI WEATHER</Text>
          <Text style={styles.headerTitle}>
            {activeTab === 'home'
              ? 'Phòng Khách'
              : activeTab === 'weather'
              ? 'Dự Báo Thời Tiết'
              : 'Nhật Ký Hệ Thống'}
          </Text>
        </View>
        <View style={styles.headerRight}>
          <View style={[styles.statusPill, { backgroundColor: connectionBadge.bg }]}>
            <View style={[styles.statusDot, { backgroundColor: connectionBadge.color }]} />
            <Text style={[styles.statusText, { color: connectionBadge.color }]}>
              {connectionBadge.text}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => {
              setDraftUrl(apiUrl);
              setDraftDeviceId(deviceId);
              setSettingsVisible(true);
            }}
          >
            <Ionicons name="settings-outline" size={22} color="#E2E8F0" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38BDF8" />
        }
      >
        {activeTab === 'home' && renderHomeTab()}
        {activeTab === 'weather' && renderWeatherTab()}
        {activeTab === 'logs' && renderLogsTab()}
      </ScrollView>

      {/* Bottom Tab Bar */}
      <View style={styles.bottomBar}>
        {[
          { key: 'home', label: 'Nhà thông minh', icon: 'home' },
          { key: 'weather', label: 'Thời tiết AI', icon: 'partly-sunny' },
          { key: 'logs', label: 'Nhật ký', icon: 'list' },
        ].map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabBtn}
              onPress={() => setActiveTab(tab.key)}
            >
              <Ionicons
                name={active ? tab.icon : `${tab.icon}-outline`}
                size={22}
                color={active ? '#38BDF8' : '#64748B'}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Settings Modal */}
      <Modal
        visible={settingsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cấu hình Kết nối Server</Text>
            <Text style={styles.inputLabel}>Cloud API URL (IP máy tính chạy Backend)</Text>
            <TextInput
              style={styles.input}
              value={draftUrl}
              onChangeText={setDraftUrl}
              placeholder="http://192.168.1.12:3000"
              placeholderTextColor="#64748B"
              autoCapitalize="none"
            />
            <Text style={styles.inputLabel}>Device ID (khớp với code ESP32)</Text>
            <TextInput
              style={styles.input}
              value={draftDeviceId}
              onChangeText={setDraftDeviceId}
              placeholder="esp32-living-room"
              placeholderTextColor="#64748B"
              autoCapitalize="none"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalCancel]}
                onPress={() => setSettingsVisible(false)}
              >
                <Text style={styles.modalCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalSave]}
                onPress={() => {
                  setApiUrl(draftUrl.trim().replace(/\/$/, ''));
                  setDeviceId(draftDeviceId.trim() || DEFAULT_DEVICE_ID);
                  setSettingsVisible(false);
                }}
              >
                <Text style={styles.modalSaveText}>Lưu & Kết nối</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0B1120',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  headerSubtitle: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  headerTitle: {
    color: '#F8FAFC',
    fontSize: 21,
    fontWeight: '800',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 24,
    gap: 14,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    gap: 12,
  },
  alertFire: { backgroundColor: '#DC2626' },
  alertHeat: { backgroundColor: '#EA580C' },
  alertMotion: { backgroundColor: '#D97706' },
  alertIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTextWrap: { flex: 1 },
  alertTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  alertDesc: { color: '#FEF2F2', fontSize: 12, marginTop: 2 },
  weatherMiniCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weatherMiniLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  weatherMiniBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  weatherMiniBadgeText: {
    color: '#FDE047',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  weatherMiniTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  weatherMiniSub: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
  },
  weatherMiniRight: {
    alignItems: 'flex-end',
  },
  weatherMiniTemp: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
  },
  weatherMiniMore: {
    color: '#BAE6FD',
    fontSize: 12,
    fontWeight: '600',
  },
  weatherHero: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
  },
  weatherHeroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  weatherLocation: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  weatherModelTag: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    marginTop: 2,
  },
  weatherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  weatherPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  weatherCenter: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  weatherBigTemp: {
    color: '#FFFFFF',
    fontSize: 64,
    fontWeight: '800',
    marginTop: 6,
  },
  weatherCondition: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  weatherSubCondition: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    marginTop: 4,
  },
  weatherStatsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  weatherStatBox: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  weatherStatDivider: {
    width: 1,
    height: 32,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  weatherStatVal: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  weatherStatLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
  },
  adviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  adviceTitle: {
    color: '#FACC15',
    fontSize: 15,
    fontWeight: '700',
  },
  adviceText: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 20,
  },
  timelineCount: {
    color: '#64748B',
    fontSize: 12,
    marginBottom: 12,
  },
  timelineScroll: {
    gap: 10,
    paddingVertical: 4,
  },
  timelineItem: {
    width: 86,
    backgroundColor: '#0F172A',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  timelineItemActive: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56,189,248,0.1)',
  },
  timelineTime: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  timelineTemp: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
  },
  timelineHum: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '600',
  },
  timelineLabel: {
    color: '#CBD5E1',
    fontSize: 10,
    textAlign: 'center',
  },
  weatherTestBtn: {
    marginTop: 14,
    backgroundColor: '#38BDF8',
    borderRadius: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  weatherTestBtnText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
  },
  card: {
    backgroundColor: '#111827',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  cardDangerBorder: { borderColor: '#EF4444' },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  circleIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: '#F8FAFC', fontSize: 17, fontWeight: '700' },
  cardSub: { color: '#94A3B8', fontSize: 12, marginTop: 2, lineHeight: 18 },
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#1E293B',
  },
  modeBtnActive: { backgroundColor: '#FACC15' },
  modeBtnText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  modeBtnTextActive: { color: '#0F172A' },
  ldrBox: {
    marginTop: 14,
    backgroundColor: '#0F172A',
    padding: 12,
    borderRadius: 12,
  },
  ldrLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  ldrLabel: { color: '#CBD5E1', fontSize: 12 },
  ldrValue: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  progressBg: {
    height: 8,
    backgroundColor: '#1E293B',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 4 },
  gridRow: { flexDirection: 'row', gap: 12 },
  gridCard: { flex: 1 },
  metricTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricLabel: { color: '#94A3B8', fontSize: 13, fontWeight: '600' },
  metricValue: { color: '#F8FAFC', fontSize: 28, fontWeight: '800', marginTop: 8 },
  metricNote: { color: '#64748B', fontSize: 12, marginTop: 4 },
  sectionTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  sensorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  sensorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  smallIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sensorName: { color: '#E2E8F0', fontSize: 14, fontWeight: '600' },
  sensorSub: { color: '#64748B', fontSize: 11, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  divider: { height: 1, backgroundColor: '#1E293B', marginVertical: 8 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resetLink: { color: '#38BDF8', fontSize: 12, fontWeight: '600', marginBottom: 12 },
  demoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  demoBtn: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1E293B',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  demoBtnDanger: {
    backgroundColor: 'rgba(239,68,68,0.25)',
    borderColor: '#EF4444',
  },
  demoBtnWarn: {
    backgroundColor: 'rgba(245,158,11,0.25)',
    borderColor: '#F59E0B',
  },
  demoBtnInfo: {
    backgroundColor: 'rgba(56,189,248,0.2)',
    borderColor: '#38BDF8',
  },
  demoBtnText: { color: '#F1F5F9', fontSize: 12, fontWeight: '600' },
  emptyText: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 12,
  },
  eventItem: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  eventDot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  eventBody: { flex: 1 },
  eventTitle: { color: '#E2E8F0', fontSize: 13, fontWeight: '700' },
  eventTime: { color: '#64748B', fontSize: 11 },
  eventMsg: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#0F172A',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingVertical: 8,
    paddingBottom: Platform.OS === 'ios' ? 16 : 10,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#38BDF8',
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#111827',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  modalTitle: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 14,
  },
  inputLabel: { color: '#94A3B8', fontSize: 12, marginBottom: 6, marginTop: 8 },
  input: {
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#334155',
    fontSize: 14,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalCancel: { backgroundColor: '#1E293B' },
  modalCancelText: { color: '#CBD5E1', fontWeight: '700' },
  modalSave: { backgroundColor: '#38BDF8' },
  modalSaveText: { color: '#0F172A', fontWeight: '800' },
});
