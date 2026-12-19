@echo off
chcp 65001 >nul
title RENT PRO 7 CLOUD - Objavljivanje na Cloudflare
cd /d "%~dp0\.."
if not exist node_modules\wrangler ( echo [GRESKA] Prvo pokrenite 01_INSTALACIJA.bat & pause & exit /b 1 )
if not exist public\index.html ( echo [GRESKA] Nema fajla public\index.html - pokrenite iz foldera projekta. & pause & exit /b 1 )
echo ==============================================
echo  Objavljivanje nove verzije na www.rentpro7.site.rs
echo  Menjaju se SAMO fajlovi aplikacije. Podaci u bazi se ne diraju.
echo ==============================================
echo Ako je Cloudflare povezan sa GitHub-om, objavljivanje ide automatski i ova skripta nije potrebna.
set /p OK=Upisite DA za nastavak: 
if /i not "%OK%"=="DA" ( echo Otkazano. & pause & exit /b 0 )
call npx wrangler whoami >nul 2>nul || call npx wrangler login
call npx wrangler pages deploy public --project-name rentpro7 --branch main
if errorlevel 1 ( echo [GRESKA] Objavljivanje nije uspelo. & pause & exit /b 1 )
echo [OK] Nova verzija je objavljena.
pause
