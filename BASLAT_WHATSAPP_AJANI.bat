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
    set GIT_CONFIG_COUNT=3
    set GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf
    set GIT_CONFIG_VALUE_0=ssh://git@github.com/
    set GIT_CONFIG_KEY_1=url.https://github.com/.insteadOf
    set GIT_CONFIG_VALUE_1=git@github.com:
    set GIT_CONFIG_KEY_2=http.sslBackend
    set GIT_CONFIG_VALUE_2=openssl
    call npm install --no-audit --no-fund
)

echo [2/2] Yerel QR ve Kontrol Ekrani aciliyor: http://localhost:3855
start "" "http://localhost:3855"

:loop
node index.js
echo [Tuna] Servis beklenmedik sekilde kapandi, 3 sn icinde otomatik yeniden baslatiliyor...
timeout /t 3 /nobreak >nul
goto loop

