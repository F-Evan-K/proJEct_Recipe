@echo off
setlocal
title Menyalakan KitchenFlow
cd /d "%~dp0"

rem Setup awal tetap mengikuti README. File ini hanya menyalakan layanan.
set "KURANG="
if not exist ".env" set "KURANG=.env"
if not exist "backend\.env" set "KURANG=backend\.env"
if not exist "frontend\.env" set "KURANG=frontend\.env"
if not exist "ml-service\.env" set "KURANG=ml-service\.env"
if not exist "backend\node_modules" set "KURANG=backend\node_modules"
if not exist "frontend\node_modules" set "KURANG=frontend\node_modules"
if not exist "ml-service\.venv\Scripts\python.exe" set "KURANG=ml-service\.venv"
if defined KURANG (
  echo Setup belum lengkap: "%KURANG%" belum ada.
  echo Ikuti bagian "Setup setelah clone" di README.md, lalu coba lagi.
  goto gagal
)

set "DOCKER_DIR=%ProgramFiles%\Docker\Docker"
if not exist "%DOCKER_DIR%\Docker Desktop.exe" set "DOCKER_DIR=%LOCALAPPDATA%\Programs\DockerDesktop"
set "PATH=%PATH%;%DOCKER_DIR%\resources\bin"

echo [1/4] Docker dan database...
docker info >nul 2>nul
if not errorlevel 1 goto database
if not exist "%DOCKER_DIR%\Docker Desktop.exe" (
  echo Docker Desktop tidak ditemukan. Buka Docker Desktop dulu, lalu coba lagi.
  goto gagal
)
start "" "%DOCKER_DIR%\Docker Desktop.exe"
set /a N=0
:tunggu_docker
docker info >nul 2>nul
if not errorlevel 1 goto database
set /a N+=1
if %N% geq 60 (
  echo Docker belum siap. Cek jendela Docker Desktop, lalu coba lagi.
  goto gagal
)
ping -n 3 127.0.0.1 >nul
goto tunggu_docker

:database
docker compose up -d --wait mysql
if errorlevel 1 (
  echo Database gagal menyala.
  goto gagal
)

echo [2/4] Layanan AI...
curl.exe -s -o nul http://127.0.0.1:8000/health
if errorlevel 1 start "KitchenFlow AI" /min cmd /k ml-service\start.cmd

echo [3/4] Backend...
curl.exe -s -o nul http://127.0.0.1:3000/api/v1/health
if errorlevel 1 start "KitchenFlow Backend" /min /d "%~dp0backend" cmd /k node_modules\.bin\ts-node.cmd src/main.ts

echo [4/4] Frontend...
curl.exe -s http://127.0.0.1:5173/ | findstr /c:"KitchenFlow" >nul
if errorlevel 1 start "KitchenFlow Frontend" /min cmd /k npm.cmd run dev

echo Menunggu semuanya siap...
set /a N=0
:tunggu_app
curl.exe -s -f -o nul http://127.0.0.1:8000/health && curl.exe -s -f -o nul http://127.0.0.1:3000/api/v1/health && curl.exe -s http://127.0.0.1:5173/ | findstr /c:"KitchenFlow" >nul
if not errorlevel 1 goto siap
set /a N+=1
if %N% geq 45 (
  echo Ada layanan yang belum siap. Cek pesan di 3 jendela hitam di taskbar.
  goto gagal
)
ping -n 3 127.0.0.1 >nul
goto tunggu_app

:siap
start "" http://127.0.0.1:5173
echo.
echo KitchenFlow siap. Jangan tutup 3 jendela hitam di taskbar.
ping -n 6 127.0.0.1 >nul
exit /b 0

:gagal
echo.
pause
exit /b 1
