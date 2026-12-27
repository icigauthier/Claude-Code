@echo off
title CRM iciGauthier
rem --- Rend Node accessible meme s'il n'est pas dans le PATH ---
set "PATH=C:\Users\Ant_G\AppData\Local\Microsoft\WinGet\Packages\OpenJS.NodeJS.LTS_Microsoft.Winget.Source_8wekyb3d8bbwe\node-v24.18.0-win-x64;%PATH%"
cd /d "%~dp0"
rem --- Toujours les donnees de cet ordi (data\crm.json), jamais la base en ligne ---
set "MONGODB_URI="
set "DATA_DIR="
set "NODE_ENV="
set "PORT="
rem --- DEMO.cmd appelle ce fichier avec "demo" : clients fictifs, dossier a part ---
set "SCRIPT=server.js"
set "PAGE=http://localhost:4321"
if /i "%~1"=="demo" set "SCRIPT=scripts\demo.mjs"
if /i "%~1"=="demo" set "PAGE=http://localhost:4322"

rem --- Ouvert depuis l'interieur du ZIP : Windows n'extrait que ce fichier-ci ---
if not exist package.json goto danszip
if not exist server.js goto danszip

where node >nul 2>&1
if errorlevel 1 goto sansnode

rem --- Installe les composants la premiere fois et apres une mise a jour ---
fc /b package-lock.json node_modules\.crm-installe >nul 2>&1
if not errorlevel 1 goto demarrer
echo.
echo   Installation des composants, une a deux minutes...
echo.
call npm install --include=dev
if not "%errorlevel%"=="0" goto echec
copy /y package-lock.json node_modules\.crm-installe >nul

:demarrer
echo.
echo   Demarrage du CRM iciGauthier...
echo   (Le navigateur va s'ouvrir tout seul dans quelques secondes.)
echo   Pour arreter le CRM : ferme cette fenetre.
echo.
rem --- Ouvre le navigateur apres 3 secondes, le temps que le serveur demarre ---
start "" powershell -WindowStyle Hidden -Command "Start-Sleep -Seconds 3; Start-Process '%PAGE%'"
node %SCRIPT%
pause
exit /b

:danszip
echo.
echo   Ce fichier a ete ouvert depuis l'interieur du ZIP.
echo   Ferme cette fenetre, fais un clic droit sur le ZIP, puis "Extraire tout".
echo   Ouvre ensuite CRM.cmd dans le dossier extrait.
pause
exit /b 1

:sansnode
echo.
echo   Node.js est introuvable. Installe la version LTS depuis https://nodejs.org
echo   puis relance CRM.cmd.
pause
exit /b 1

:echec
echo.
echo   L'installation a echoue. Verifie ta connexion Internet et relance CRM.cmd.
echo   Tes donnees n'ont pas ete touchees.
pause
exit /b 1
