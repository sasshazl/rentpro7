@echo off
chcp 65001 >nul
title RENT PRO 7 CLOUD - Backup
cd /d "%~dp0\.."
for /f %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HH-mm"') do set D=%%d
if not exist backup mkdir backup
echo Pravim lokalnu kopiju fajlova aplikacije i migracija baze...
powershell -NoProfile -Command "Compress-Archive -Path public,supabase,docs,scripts,tests,wrangler.toml,package.json -DestinationPath 'backup\RENT_PRO_7_aplikacija_%D%.zip' -Force"
if errorlevel 1 ( echo [GRESKA] Kopija nije napravljena. & pause & exit /b 1 )
echo [OK] backup\RENT_PRO_7_aplikacija_%D%.zip
echo.
echo PODACI (vlasnici, rezervacije, obracuni) se cuvaju u cloud bazi:
echo  - automatski backup svake noci
echo  - rucni backup i izvoz: aplikacija - Podesavanja - Rezervne kopije - "Napravi backup sada" / "Izvoz JSON"
start "" https://www.rentpro7.site.rs
pause
