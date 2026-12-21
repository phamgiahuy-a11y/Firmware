const express = require('express');
const cors = require('cors');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// In-memory store per deviceId
const devices = new Map();

function getOrCreateDevice(deviceId) {
  if (!devices.has(deviceId)) {
    devices.set(deviceId, {
      deviceId,
      // Desired control state (synced back to ESP32)
      mode: 'auto', // 'auto' | 'on' | 'off'
      buzzerEnabled: true,
      // Latest telemetry from ESP32
      telemetry: {
        motionDetected: false,
        ledOn: false,
        buzzerOn: false,
        temperature: 28.5,
        humidity: 65.0,
        ldrValue: 1100,
        lightPercent: 73,
        isDark: false,
        overheat: false,
        fire: false,
        ip: 'Chưa kết nối ESP32',
      },
      lastSeen: 0,
      isSimulated: false,
      events: [],
    });
  }
  return devices.get(deviceId);
}

function addEvent(device, type, title, message, severity = 'info') {
  const event = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    title,
    message,
    severity, // 'info' | 'warning' | 'danger' | 'success'
    timestamp: new Date().toISOString(),
  };
  device.events.unshift(event);
  if (device.events.length > 50) {
    device.events.length = 50;
  }
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// ESP32 Telemetry endpoint (matches ESP32 cloudTask)
app.post('/api/devices/:deviceId/telemetry', (req, res) => {
  const { deviceId } = req.params;
  const device = getOrCreateDevice(deviceId);
  const body = req.body || {};

  const prev = device.telemetry;
  const prevOnline = device.lastSeen > 0 && Date.now() - device.lastSeen < 10000;

  // If user pressed physical button or serial 'm' on ESP32
  if (body.modeChanged && ['auto', 'on', 'off'].includes(body.mode)) {
    device.mode = body.mode;
    addEvent(
      device,
      'mode',
      'Đổi chế độ trên thiết bị',
      `Nút bấm/Serial chuyển đèn sang chế độ ${body.mode.toUpperCase()}`,
      'info'
    );
  }

  if (!prevOnline) {
    addEvent(
      device,
      'system',
      'ESP32 đã kết nối',
      `Thiết bị ${deviceId} online (${body.ip || 'WiFi'})`,
      'success'
    );
  }

  // Detect transitions for event logging
  if (body.fire && !prev.fire) {
    addEvent(
      device,
      'fire',
      'CẢNH BÁO CHÁY!',
      'Cảm biến lửa phát hiện có cháy! Đã kích hoạt còi & đèn đỏ.',
      'danger'
    );
  } else if (!body.fire && prev.fire) {
    addEvent(device, 'fire_clear', 'Hết cảnh báo cháy', 'Cảm biến lửa trở lại bình thường.', 'success');
  }

  if (body.overheat && !prev.overheat) {
    addEvent(
      device,
      'overheat',
      'CẢNH BÁO NHIỆT ĐỘ CAO!',
      `Nhiệt độ đạt ${body.temperature ?? '--'}°C (ngưỡng >= 45°C).`,
      'warning'
    );
  } else if (!body.overheat && prev.overheat) {
    addEvent(
      device,
      'overheat_clear',
      'Nhiệt độ ổn định',
      `Nhiệt độ giảm về mức an toàn (${body.temperature ?? '--'}°C).`,
      'success'
    );
  }

  if (body.newMotionEvent || (body.motionDetected && !prev.motionDetected)) {
    addEvent(
      device,
      'motion',
      'Phát hiện chuyển động',
      'Cảm biến PIR ghi nhận có người di chuyển trong khu vực.',
      'warning'
    );
  }

  if (typeof body.ledOn === 'boolean' && body.ledOn !== prev.ledOn) {
    addEvent(
      device,
      'light',
      body.ledOn ? 'Đèn đã BẬT' : 'Đèn đã TẮT',
      `Trạng thái đèn chiếu sáng thay đổi (chế độ ${device.mode.toUpperCase()}).`,
      'info'
    );
  }

  device.telemetry = {
    motionDetected: Boolean(body.motionDetected),
    ledOn: Boolean(body.ledOn),
    buzzerOn: Boolean(body.buzzerOn),
    temperature: typeof body.temperature === 'number' ? body.temperature : null,
    humidity: typeof body.humidity === 'number' ? body.humidity : null,
    ldrValue: typeof body.ldrValue === 'number' ? body.ldrValue : 0,
    lightPercent: typeof body.lightPercent === 'number' ? body.lightPercent : 0,
    isDark: Boolean(body.isDark),
    overheat: Boolean(body.overheat),
    fire: Boolean(body.fire),
    ip: body.ip || prev.ip,
  };
  device.lastSeen = Date.now();
  device.isSimulated = false;

  // ESP32 parses "mode" and "buzzerEnabled" from JSON response
  res.json({
    ok: true,
    mode: device.mode,
    buzzerEnabled: device.buzzerEnabled,
  });
});

// Mobile App: get device state
app.get('/api/devices/:deviceId', (req, res) => {
  const { deviceId } = req.params;
  const device = getOrCreateDevice(deviceId);
  const online = device.lastSeen > 0 && Date.now() - device.lastSeen < 10000;

  res.json({
    deviceId: device.deviceId,
    online,
    isSimulated: device.isSimulated,
    lastSeen: device.lastSeen,
    mode: device.mode,
    buzzerEnabled: device.buzzerEnabled,
    telemetry: device.telemetry,
    events: device.events,
  });
});

// Mobile App: control mode / buzzer
app.post('/api/devices/:deviceId/control', (req, res) => {
  const { deviceId } = req.params;
  const device = getOrCreateDevice(deviceId);
  const { mode, buzzerEnabled } = req.body || {};

  if (mode && ['auto', 'on', 'off'].includes(mode) && mode !== device.mode) {
    device.mode = mode;
    // If ESP32 is offline (demo mode), reflect light state immediately
    const online = device.lastSeen > 0 && Date.now() - device.lastSeen < 10000;
    if (!online) {
      device.telemetry.ledOn =
        mode === 'on' ? true : mode === 'off' ? false : device.telemetry.isDark;
    }
    const label = mode === 'auto' ? 'TỰ ĐỘNG (Cảm biến ánh sáng)' : mode === 'on' ? 'BẬT THỦ CÔNG' : 'TẮT THỦ CÔNG';
    addEvent(device, 'mode', 'Điều khiển từ App', `Chuyển đèn sang chế độ ${label}`, 'info');
  }

  if (typeof buzzerEnabled === 'boolean' && buzzerEnabled !== device.buzzerEnabled) {
    device.buzzerEnabled = buzzerEnabled;
    addEvent(
      device,
      'buzzer',
      buzzerEnabled ? 'Đã bật còi báo động' : 'Đã tắt còi báo động',
      'Cập nhật cài đặt còi từ ứng dụng di động.',
      'info'
    );
  }

  res.json({
    ok: true,
    mode: device.mode,
    buzzerEnabled: device.buzzerEnabled,
    telemetry: device.telemetry,
  });
});

// Demo/Simulator endpoint for testing mobile app without physical ESP32
app.post('/api/devices/:deviceId/simulate', (req, res) => {
  const { deviceId } = req.params;
  const device = getOrCreateDevice(deviceId);
  const { action } = req.body || {};

  device.isSimulated = true;
  const t = device.telemetry;

  switch (action) {
    case 'toggle_fire':
      t.fire = !t.fire;
      t.buzzerOn = t.fire;
      addEvent(
        device,
        t.fire ? 'fire' : 'fire_clear',
        t.fire ? 'CẢNH BÁO CHÁY! (Demo)' : 'Hết cảnh báo cháy (Demo)',
        t.fire ? 'Giả lập phát hiện lửa từ cảm biến cháy.' : 'Đã tắt giả lập cháy.',
        t.fire ? 'danger' : 'success'
      );
      break;
    case 'toggle_overheat':
      t.overheat = !t.overheat;
      t.temperature = t.overheat ? 48.5 : 28.5;
      t.buzzerOn = t.overheat && device.buzzerEnabled;
      addEvent(
        device,
        t.overheat ? 'overheat' : 'overheat_clear',
        t.overheat ? 'NHIỆT ĐỘ CAO! (Demo)' : 'Nhiệt độ bình thường (Demo)',
        `Nhiệt độ hiện tại: ${t.temperature}°C`,
        t.overheat ? 'warning' : 'success'
      );
      break;
    case 'toggle_motion':
      t.motionDetected = !t.motionDetected;
      if (t.motionDetected) {
        addEvent(
          device,
          'motion',
          'Phát hiện chuyển động (Demo)',
          'Giả lập cảm biến PIR phát hiện chuyển động.',
          'warning'
        );
      }
      break;
    case 'toggle_dark':
      t.isDark = !t.isDark;
      t.ldrValue = t.isDark ? 3100 : 450;
      t.lightPercent = t.isDark ? 24 : 89;
      if (device.mode === 'auto') {
        t.ledOn = t.isDark;
      }
      addEvent(
        device,
        'light',
        t.isDark ? 'Trời tối (Demo)' : 'Trời sáng (Demo)',
        `Ánh sáng ${t.lightPercent}%${device.mode === 'auto' ? ` → Đèn ${t.ledOn ? 'BẬT' : 'TẮT'}` : ''}`,
        'info'
      );
      break;
    case 'reset':
      t.fire = false;
      t.overheat = false;
      t.motionDetected = false;
      t.buzzerOn = false;
      t.temperature = 28.5;
      t.humidity = 65.0;
      t.isDark = false;
      t.ldrValue = 800;
      t.lightPercent = 80;
      t.ledOn = device.mode === 'on';
      addEvent(device, 'system', 'Đặt lại trạng thái (Demo)', 'Mọi cảm biến về trạng thái an toàn.', 'success');
      break;
    default:
      break;
  }

  res.json({
    ok: true,
    telemetry: device.telemetry,
    events: device.events,
  });
});

// Clear event logs
app.delete('/api/devices/:deviceId/events', (req, res) => {
  const { deviceId } = req.params;
  const device = getOrCreateDevice(deviceId);
  device.events = [];
  res.json({ ok: true });
});

function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n========================================`);
  console.log(`  SMART HOME CLOUD API RUNNING`);
  console.log(`  Local:   http://localhost:${PORT}`);
  getLocalIPs().forEach((ip) => {
    console.log(`  Network: http://${ip}:${PORT}`);
  });
  console.log(`========================================\n`);
});
