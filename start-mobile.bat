@echo off
cd /d "%~dp0mobile-app"
set NODE_OPTIONS=--require ./node20-polyfill.js
echo Dang khoi dong Expo App (quet ma QR bang Expo Go)...
npx expo start --lan
pause
