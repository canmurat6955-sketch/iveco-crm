@echo off
chcp 65001 >nul
title IVECO CRM - Tuna WhatsApp ve Pipeline Ajani (Salt-Okunur QR Dinleyici)
cd /d "%~dp0whatsapp-bridge"

echo ==============================================================
echo   IVECO CRM - Tuna WhatsApp ^& Pipeline Ajani Baslatiliyor...
echo   Ucretsiz, Uyeliksiz, Salt-Okunur (Otomatik Mesaj Atmaz)
echo ==============================================================
echo.

if not exist "node_modules" (
    echo [1/2] Ilk kurulum: WhatsApp baglanti paketleri indiriliyor ^(yaklasik 20-30 sn^)...
    call npm install --no-audit --no-fund
)

echo [2/2] Yerel QR ve Kontrol Ekrani aciliyor: http://localhost:3855
start "" "http://localhost:3855"
node index.js
pause
