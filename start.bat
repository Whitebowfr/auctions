@echo off
REM ------------------------------------------------------------
REM Lance l'application "Gestionnaire de ventes aux encheres".
REM Demarre le serveur backend (qui sert aussi le frontend compile
REM sur http://localhost:8080), puis ouvre l'application dans le
REM navigateur par defaut.
REM ------------------------------------------------------------

cd /d "%~dp0backend"

REM Le serveur tourne dans sa propre fenetre (logs visibles, Ctrl+C pour arreter)
start "Encheres - serveur" cmd /k "npx tsx server.ts"

REM Laisse le serveur le temps de demarrer avant d'ouvrir le navigateur
timeout /t 3 /nobreak >nul
start "" http://localhost:8080
