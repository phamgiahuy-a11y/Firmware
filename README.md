# Hệ thống Đèn Cảm Biến Chuyển Động ESP32 (Cloud API + Mobile App)

Dự án hoàn chỉnh gồm 3 phần kết nối với nhau qua Internet (Cloud API):

| Thành phần | Thư mục / File | Chức năng |
|---|---|---|
| **Source Code Arduino** | `arduino/pir_cloud_esp32/pir_cloud_esp32.ino` | Code ESP32 đọc cảm biến PIR (GPIO13), điều khiển LED (GPIO4), gửi trạng thái & nhận lệnh từ Cloud API |
| **Source BackEnd** | `backend/` (`server.js`, `storage.js`) | Máy chủ Node.js + Express nhận dữ liệu từ ESP32, lưu lịch sử, cung cấp REST API cho App |
| **Link Cloud API** | Deploy thư mục `backend/` lên Render.com | Đường dẫn `https://...onrender.com` để ESP32 và App gọi qua Internet |
| **Source App di động** | `mobile-app/` | Ứng dụng React Native (Expo) 3 màn hình: Trang chủ, Lịch sử, Cài đặt |

---

## 1. Chạy & Test Backend trên máy (Local)

```bash
cd backend
npm install
npm start
```

Mở trình duyệt vào `http://localhost:3000` để xem trang trạng thái API.

---

## 2. Đưa Backend lên Internet để lấy Link Cloud API (Miễn phí trên Render)

1. Đưa thư mục dự án lên **GitHub** (tạo 1 repo mới và push toàn bộ code lên).
2. Vào [https://render.com](https://render.com) → Đăng nhập bằng GitHub → Chọn **New +** → **Web Service**.
3. Chọn repo vừa tạo, cấu hình:
   - **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
4. Bấm **Create Web Service**. Sau ~2 phút bạn sẽ có **Link Cloud API** dạng:
   `https://smart-pir-light-api.onrender.com`

---

## 3. Nạp code ESP32 (`pir_cloud_esp32.ino`)

Mở file `arduino/pir_cloud_esp32/pir_cloud_esp32.ino` trong Arduino IDE (hoặc copy vào Wokwi):

1. Sửa 3 dòng cấu hình ở đầu file:
   ```cpp
   const char* WIFI_SSID = "TEN_WIFI_2.4GHZ";
   const char* WIFI_PASS = "MAT_KHAU_WIFI";
   String CLOUD_API_URL = "https://smart-pir-light-api.onrender.com";
   ```
2. Đấu dây:
   - PIR: `VCC → VIN (5V)`, `GND → GND`, `OUT → GPIO13`
   - LED: `GPIO4 → điện trở 220Ω → LED (+), LED (−) → GND`
3. Nạp code lên ESP32 và mở Serial Monitor (`115200`).

---

## 4. Chạy App di động trên điện thoại (Expo Go)

1. Cài ứng dụng **Expo Go** trên điện thoại (CH Play / App Store).
2. Trên máy tính, mở terminal trong thư mục `mobile-app`:
   ```bash
   cd mobile-app
   npm install
   npx expo start
   ```
3. Quét mã QR hiện ra bằng ứng dụng Expo Go (Android) hoặc Camera (iPhone).
4. Trong App: vào tab **Cài đặt → Thiết bị (Đổi)** → nhập **Link Cloud API** (hoặc `http://IP_MAY_TINH:3000` nếu chạy local cùng WiFi) → bấm **Kiểm tra API** → **Lưu cấu hình**.
5. Có thể bấm **Giả lập chuyển động (Test Cloud API)** ngay trong tab Cài đặt để kiểm tra luồng dữ liệu kể cả khi chưa cắm ESP32.
