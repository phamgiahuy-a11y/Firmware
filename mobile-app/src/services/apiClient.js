import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "@smart_pir_light_config_v1";

// Thay bằng Link Cloud API sau khi deploy lên Render/Railway
export const DEFAULT_CONFIG = {
  apiUrl: "http://192.168.1.12:3000",
  deviceId: "esp32-living-room",
};

export async function loadConfig() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      apiUrl: (parsed.apiUrl || DEFAULT_CONFIG.apiUrl).replace(/\/+$/, ""),
      deviceId: parsed.deviceId || DEFAULT_CONFIG.deviceId,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function saveConfig(nextConfig) {
  const clean = {
    apiUrl: String(nextConfig.apiUrl || DEFAULT_CONFIG.apiUrl)
      .trim()
      .replace(/\/+$/, ""),
    deviceId: String(nextConfig.deviceId || DEFAULT_CONFIG.deviceId).trim(),
  };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export function fetchDeviceState(config) {
  return requestJson(
    `${config.apiUrl}/api/devices/${encodeURIComponent(config.deviceId)}/state`
  );
}

export function updateDeviceMode(config, mode) {
  return requestJson(
    `${config.apiUrl}/api/devices/${encodeURIComponent(config.deviceId)}/mode`,
    {
      method: "POST",
      body: JSON.stringify({ mode }),
    }
  );
}

export function updateDeviceSettings(config, settings) {
  return requestJson(
    `${config.apiUrl}/api/devices/${encodeURIComponent(config.deviceId)}/settings`,
    {
      method: "PUT",
      body: JSON.stringify(settings),
    }
  );
}

export function fetchDeviceHistory(config, range = "today") {
  return requestJson(
    `${config.apiUrl}/api/devices/${encodeURIComponent(config.deviceId)}/history?range=${range}`
  );
}

export function clearDeviceHistory(config) {
  return requestJson(
    `${config.apiUrl}/api/devices/${encodeURIComponent(config.deviceId)}/history`,
    { method: "DELETE" }
  );
}

export function simulateMotionEvent(config) {
  return requestJson(
    `${config.apiUrl}/api/devices/${encodeURIComponent(config.deviceId)}/simulate`,
    { method: "POST" }
  );
}

export function checkServerHealth(apiUrl) {
  const cleanUrl = String(apiUrl || "").trim().replace(/\/+$/, "");
  return requestJson(`${cleanUrl}/api/health`);
}
