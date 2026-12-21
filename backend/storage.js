const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const MAX_HISTORY_ITEMS = 500;
const ONLINE_TIMEOUT_MS = 15_000;
const TZ_OFFSET_MS = Number(process.env.TIMEZONE_OFFSET_HOURS || 7) * 3600 * 1000;

const VALID_MODES = new Set(["auto", "on", "off"]);
const VALID_SENSITIVITIES = new Set(["low", "medium", "high"]);

function createDefaultDevice(deviceId) {
  return {
    deviceId,
    deviceName: "ESP32 qua WiFi",
    location: "Phòng khách",
    mode: "auto",
    ledOn: false,
    motionDetected: false,
    lightLevel: null,
    isDark: true,
    ip: null,
    lastSeenAt: null,
    lastMotionAt: null,
    settings: {
      holdSeconds: 10,
      sensitivity: "medium",
      darkOnly: false,
      notifications: false,
    },
    history: [],
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadDb() {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    const initial = {
      devices: {
        "esp32-living-room": createDefaultDevice("esp32-living-room"),
      },
    };
    saveDb(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(DB_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.devices) {
      throw new Error("Invalid DB structure");
    }
    return parsed;
  } catch (err) {
    console.warn("Failed to read db.json, resetting to defaults:", err.message);
    const fallback = {
      devices: {
        "esp32-living-room": createDefaultDevice("esp32-living-room"),
      },
    };
    saveDb(fallback);
    return fallback;
  }
}

function saveDb(db) {
  ensureDataDir();
  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tempPath, DB_PATH);
}

function getLocalDayKey(dateOrMs) {
  const ms = typeof dateOrMs === "number" ? dateOrMs : Date.parse(dateOrMs);
  const local = new Date(ms + TZ_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, "0");
  const d = String(local.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getOrCreateDevice(db, deviceId) {
  const cleanId = String(deviceId || "esp32-living-room").trim() || "esp32-living-room";
  if (!db.devices[cleanId]) {
    db.devices[cleanId] = createDefaultDevice(cleanId);
    saveDb(db);
  }
  return db.devices[cleanId];
}

function buildDeviceState(device) {
  const now = Date.now();
  const todayKey = getLocalDayKey(now);
  const todayCount = device.history.filter(
    (item) => getLocalDayKey(item.timestamp) === todayKey
  ).length;

  const isOnline = Boolean(
    device.lastSeenAt && now - Date.parse(device.lastSeenAt) <= ONLINE_TIMEOUT_MS
  );

  return {
    deviceId: device.deviceId,
    deviceName: device.deviceName,
    location: device.location,
    isOnline,
    mode: device.mode,
    ledOn: device.ledOn,
    motionDetected: device.motionDetected,
    lightLevel: device.lightLevel,
    isDark: device.isDark,
    ip: device.ip,
    lastSeenAt: device.lastSeenAt,
    lastMotionAt: device.lastMotionAt,
    todayCount,
    settings: { ...device.settings },
    serverTime: new Date(now).toISOString(),
  };
}

function appendHistoryEvent(device, source = "pir") {
  const nowIso = new Date().toISOString();
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: nowIso,
    durationSeconds: device.settings.holdSeconds,
    source,
  };
  device.history.unshift(entry);
  if (device.history.length > MAX_HISTORY_ITEMS) {
    device.history = device.history.slice(0, MAX_HISTORY_ITEMS);
  }
  device.lastMotionAt = nowIso;
  return entry;
}

function filterHistory(device, range = "today") {
  const now = Date.now();
  const todayKey = getLocalDayKey(now);
  const sevenDaysAgoMs = now - 7 * 24 * 3600 * 1000;

  const events = device.history.filter((item) => {
    const ts = Date.parse(item.timestamp);
    if (Number.isNaN(ts)) return false;
    if (range === "7days") {
      return ts >= sevenDaysAgoMs;
    }
    return getLocalDayKey(ts) === todayKey;
  });

  const todayCount = device.history.filter(
    (item) => getLocalDayKey(item.timestamp) === todayKey
  ).length;

  return {
    deviceId: device.deviceId,
    range: range === "7days" ? "7days" : "today",
    todayCount,
    totalCount: events.length,
    events,
  };
}

module.exports = {
  VALID_MODES,
  VALID_SENSITIVITIES,
  loadDb,
  saveDb,
  getOrCreateDevice,
  buildDeviceState,
  appendHistoryEvent,
  filterHistory,
};
