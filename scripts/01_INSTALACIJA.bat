@echo off
chcp 65001 >nul
title RENT PRO 7 CLOUD - Instalacija alata
cd /d "%~dp0\.."
echo ==============================================
echo  RENT PRO 7 CLOUD - instalacija alata
echo  (samo za lokalno pokretanje i rucno objavljivanje)
echo ==============================================
where node >nul 2>nul
if errorlevel 1 (
  echo [GRESKA] Node.js nije instaliran.
  echo Preuzmite verziju LTS sa https://nodejs.org , instalirajte i pokrenite ovu skriptu ponovo.
  pause & exit /b 1
)
for /f "tokens=1 delims=v." %%a in ('node -v') do set NV=%%a
node -e "process.exit(parseInt(process.versions.node)>=18?0:1)"
if errorlevel 1 ( echo [GRESKA] Potreban je Node.js 18 ili noviji. Trenutno: & node -v & pause & exit /b 1 )
echo [OK] Node.js:
node -v
echo Instaliram alate (wrangler, playwright) u folder projekta...
call npm install --no-audit --no-fund
if errorlevel 1 ( echo [GRESKA] Instalacija nije uspela. Proverite internet vezu. & pause & exit /b 1 )
echo.
echo [OK] Instalacija je zavrsena. Podaci aplikacije nisu menjani.
pause
