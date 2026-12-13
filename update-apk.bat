@echo off
chcp 65001 >nul
echo ===================================================
echo   تحديث وبناء ونشر نسخة جديدة من تطبيق مافيا (APK)
echo ===================================================
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\build-apk.ps1" -BumpVersion -PublishCloud
pause
