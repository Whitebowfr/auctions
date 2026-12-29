@echo off
REM ------------------------------------------------------------
REM Met a jour l'application "Gestionnaire de ventes aux encheres"
REM (git pull + dependances backend). A lancer depuis le dossier
REM du projet.
REM ------------------------------------------------------------
cd /d "%~dp0"

echo ============================================================
echo    Mise a jour - Gestionnaire de ventes aux encheres
echo ============================================================
echo.

where git >nul 2>nul
if errorlevel 1 (
    echo [ERREUR] Git n'est pas installe ou absent du PATH.
    pause
    exit /b 1
)

echo [1/2] Recuperation des dernieres modifications (git pull)...
git pull
if errorlevel 1 (
    echo.
    echo [ERREUR] Le "git pull" a echoue : le depot est peut-etre
    echo en conflit ou inaccessible. Corrigez le probleme, puis
    echo relancez ce script.
    pause
    exit /b 1
)

echo.
echo [2/2] Mise a jour des dependances du backend...
pushd backend
call npm install --omit=dev
if errorlevel 1 (
    echo [ERREUR] Installation des dependances du backend echouee.
    popd
    pause
    exit /b 1
)
popd

echo.
echo ============================================================
echo    Mise a jour terminee avec succes.
echo    Lancez start.bat pour demarrer l'application.
echo ============================================================
echo.
pause