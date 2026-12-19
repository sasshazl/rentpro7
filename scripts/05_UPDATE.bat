@echo off
chcp 65001 >nul
title RENT PRO 7 CLOUD - Azuriranje
cd /d "%~dp0\.."
echo ==============================================
echo  Azuriranje aplikacije. Podaci u bazi se NE menjaju.
echo ==============================================
echo 1) Napravite backup podataka u aplikaciji: Podesavanja - Rezervne kopije - "Napravi backup sada".
set /p OK=Da li je backup napravljen? Upisite DA: 
if /i not "%OK%"=="DA" ( echo Otkazano - prvo napravite backup. & pause & exit /b 0 )
call "%~dp0\04_BACKUP.bat"
where git >nul 2>nul
if errorlevel 1 ( echo [GRESKA] Git nije instaliran ^(https://git-scm.com^). Novu verziju mozete i raspakovati rucno preko starih fajlova u folderu public. & pause & exit /b 1 )
git pull --ff-only
if errorlevel 1 ( echo [GRESKA] Preuzimanje nove verzije nije uspelo - lokalne izmene nisu dirane. & pause & exit /b 1 )
call "%~dp0\03_OBJAVI_CLOUDFLARE.bat"
