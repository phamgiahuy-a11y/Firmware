const path = require("path");
const express = require("express");
const cors = require("cors");
const {
  VALID_MODES,
  VALID_SENSITIVITIES,
  loadDb,
  saveDb,
  getOrCreateDevice,
  buildDeviceState,
  appendHistoryEvent,
  filterHistory,
} = require("./storage");

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json({ limit: "256kb" }));

const db = loadDb();

app.get("/", (req, res) => {
  const deviceIds = Object.keys(db.devices);
  const firstDevice = getOrCreateDevice(db, deviceIds[0] || "esp32-living-room");
  const state = buildDeviceState(firstDevice);

  res.type("html").send(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Smart PIR Light Cloud API</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #121417; color: #f3f4f6; margin: 0; padding: 24px; }
    .wrap { max-width: 720px; margin: 0 auto; }
    .card { background: #1c1f26; border: 1px solid #2b303b; border-radius: 16px; padding: 20px; margin-bottom: 16px; }
    h1 { margin: 0 0 8px; color: #f5b83d; font-size: 22px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .online { background: rgba(34,197,94,.16); color: #4ade80; }
    .offline { background: rgba(239,68,68,.16); color: #f87171; }
    code { background: #121417; padding: 2px 6px; border-radius: 6px; color: #f5b83d; font-size: 13px; }
    ul { padding-left: 18px; line-height: 1.8; color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Smart PIR Light — Cloud API</h1>
      <p>Backend đang hoạt động. Thiết bị mặc định: <code>${state.deviceId}</code>
        <span class="badge ${state.isOnline ? "online" : "offline"}">${state.isOnline ? "ESP32 trực tuyến" : "ESP32 ngoại tuyến"}</span>
      </p>
      <p>Trạng thái đèn: <strong>${state.ledOn ? "Đang sáng" : "Đang tắt"}</strong> · Chế độ: <code>${state.mode}</code> · Hôm nay: <strong>${state.todayCount}</strong> lần chuyển động</p>
      <p style="margin-top:16px;margin-bottom:0;"><a href="/app" style="display:inline-block;background:#f5b83d;color:#1a1508;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:700;font-size:14px;">Mở Giao Diện Điều Khiển (Web App)</a></p>
    </div>
    <div class="card">
      <strong>API Endpoints</strong>
      <ul>
        <li><code>GET /api/health</code> — Kiểm tra server</li>
        <li><code>GET /api/devices/:deviceId/state</code> — Lấy trạng thái & cài đặt</li>
        <li><code>POST /api/devices/:deviceId/telemetry</code> — ESP32 gửi trạng thái PIR/LED và nhận lệnh</li>
        <li><code>POST /api/devices/:deviceId/mode</code> — Đổi chế độ (<code>auto</code> | <code>on</code> | <code>off</code>)</li>
        <li><code>PUT /api/devices/:deviceId/settings</code> — Cập nhật cài đặt</li>
        <li><code>GET /api/devices/:deviceId/history?range=today|7days</code> — Lấy lịch sử chuyển động</li>
        <li><code>POST /api/devices/:deviceId/simulate</code> — Giả lập phát hiện chuyển động để test</li>
      </ul>
    </div>
  </div>
</body>
</html>`);
});

app.get("/app", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "app.html"));
});

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    service: "smart-pir-light-backend",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/devices", (req, res) => {
  const list = Object.values(db.devices).map(buildDeviceState);
  res.json({ devices: list });
});

app.get("/api/devices/:deviceId/state", (req, res) => {
  const device = getOrCreateDevice(db, req.params.deviceId);
  res.json(buildDeviceState(device));
});

app.post("/api/devices/:deviceId/telemetry", (req, res) => {
  const device = getOrCreateDevice(db, req.params.deviceId);
  const {
    motionDetected,
    ledOn,
    lightLevel,
    isDark,
    ip,
    newMotionEvent,
  } = req.body || {};

  const prevMotion = device.motionDetected;
  const prevLed = device.ledOn;
  const prevIp = device.ip;
  const nextMotion =
    typeof motionDetected === "boolean" ? motionDetected : prevMotion;

  device.lastSeenAt = new Date().toISOString();
  device.motionDetected = nextMotion;

  if (typeof ledOn === "boolean") {
    device.ledOn = ledOn;
  }
  if (typeof lightLevel === "number" && Number.isFinite(lightLevel)) {
    device.lightLevel = lightLevel;
  }
  if (typeof isDark === "boolean") {
    device.isDark = isDark;
  }
  if (typeof ip === "string" && ip.trim()) {
    device.ip = ip.trim();
  }

  let loggedEvent = null;
  if (newMotionEvent === true || (!prevMotion && nextMotion)) {
    loggedEvent = appendHistoryEvent(device, "pir");
  }

  // Chi ghi file db.json khi trang thai hoac lich su thay doi, tranh ghi dia lien tuc moi giay
  if (
    loggedEvent ||
    device.motionDetected !== prevMotion ||
    device.ledOn !== prevLed ||
    device.ip !== prevIp
  ) {
    saveDb(db);
  }

  res.json({
    ok: true,
    mode: device.mode,
    holdSeconds: device.settings.holdSeconds,
    sensitivity: device.settings.sensitivity,
    darkOnly: device.settings.darkOnly,
    loggedEvent,
  });
});

app.post("/api/devices/:deviceId/mode", (req, res) => {
  const device = getOrCreateDevice(db, req.params.deviceId);
  const { mode } = req.body || {};

  if (!VALID_MODES.has(mode)) {
    return res.status(400).json({
      ok: false,
      error: "Chế độ không hợp lệ. Chỉ chấp nhận: auto, on, off.",
    });
  }

  device.mode = mode;
  if (mode === "on") {
    device.ledOn = true;
  } else if (mode === "off") {
    device.ledOn = false;
  } else if (mode === "auto" && !device.motionDetected) {
    device.ledOn = false;
  }

  saveDb(db);
  res.json({
    ok: true,
    state: buildDeviceState(device),
  });
});

app.put("/api/devices/:deviceId/settings", (req, res) => {
  const device = getOrCreateDevice(db, req.params.deviceId);
  const {
    holdSeconds,
    sensitivity,
    darkOnly,
    notifications,
    location,
    deviceName,
  } = req.body || {};

  if (holdSeconds !== undefined) {
    const parsed = Number(holdSeconds);
    if (!Number.isFinite(parsed) || parsed < 3 || parsed > 600) {
      return res.status(400).json({
        ok: false,
        error: "holdSeconds phải nằm trong khoảng 3 đến 600 giây.",
      });
    }
    device.settings.holdSeconds = Math.round(parsed);
  }

  if (sensitivity !== undefined) {
    if (!VALID_SENSITIVITIES.has(sensitivity)) {
      return res.status(400).json({
        ok: false,
        error: "sensitivity phải là low, medium hoặc high.",
      });
    }
    device.settings.sensitivity = sensitivity;
  }

  if (typeof darkOnly === "boolean") {
    device.settings.darkOnly = darkOnly;
  }

  if (typeof notifications === "boolean") {
    device.settings.notifications = notifications;
  }

  if (typeof location === "string" && location.trim()) {
    device.location = location.trim().slice(0, 60);
  }

  if (typeof deviceName === "string" && deviceName.trim()) {
    device.deviceName = deviceName.trim().slice(0, 60);
  }

  saveDb(db);
  res.json({
    ok: true,
    state: buildDeviceState(device),
  });
});

app.get("/api/devices/:deviceId/history", (req, res) => {
  const device = getOrCreateDevice(db, req.params.deviceId);
  const range = req.query.range === "7days" ? "7days" : "today";
  res.json(filterHistory(device, range));
});

app.delete("/api/devices/:deviceId/history", (req, res) => {
  const device = getOrCreateDevice(db, req.params.deviceId);
  device.history = [];
  device.lastMotionAt = null;
  saveDb(db);
  res.json({ ok: true });
});

app.post("/api/devices/:deviceId/simulate", (req, res) => {
  const device = getOrCreateDevice(db, req.params.deviceId);
  device.lastSeenAt = new Date().toISOString();
  device.motionDetected = true;
  if (device.mode !== "off") {
    device.ledOn = true;
  }
  const event = appendHistoryEvent(device, "simulate");
  saveDb(db);
  res.json({
    ok: true,
    event,
    state: buildDeviceState(device),
  });
});

app.listen(PORT, () => {
  console.log(`Smart PIR Light Cloud API running on http://localhost:${PORT}`);
});
