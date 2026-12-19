@echo off
chcp 65001 >nul
title RENT PRO 7 CLOUD - Lokalno pokretanje
cd /d "%~dp0\.."
if not exist node_modules\wrangler ( echo [GRESKA] Prvo pokrenite 01_INSTALACIJA.bat & pause & exit /b 1 )
echo ==============================================
echo  PAZNJA: lokalna verzija radi sa PRAVOM bazom.
echo  Sve sto unesete vide i ostali korisnici.
echo ==============================================
echo Otvaram http://localhost:8788  (zatvorite ovaj prozor za kraj)
start "" http://localhost:8788
call npx wrangler pages dev public --port 8788
pause
