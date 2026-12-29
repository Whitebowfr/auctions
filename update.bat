@echo off
REM ------------------------------------------------------------
REM Met a jour l'application "Gestionnaire de ventes aux encheres"
REM depuis le depot Git, reinstalle les dependances et recompile
REM le frontend. A lancer depuis le dossier du projet.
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

echo [1/4] Recuperation des dernieres modifications (git pull)...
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
echo [2/4] Mise a jour des dependances du backend...
pushd backend
call npm install
if errorlevel 1 (
    echo [ERREUR] Installation des dependances du backend echouee.
    popd
    pause
    exit /b 1
)
popd

echo.
echo [3/4] Mise a jour des dependances du frontend...
pushd frontend
call npm install
if errorlevel 1 (
    echo [ERREUR] Installation des dependances du frontend echouee.
    popd
    pause
    exit /b 1
)

echo.
echo [4/4] Compilation du frontend (quelques instants)...
REM Le script "npm run build" du frontend utilise une syntaxe
REM incompatible avec l'invite de commandes Windows : on definit
REM les variables d'environnement ici et on compile directement.
set BUILD_PATH=..\backend\public
set GENERATE_SOURCEMAP=false
call npx react-scripts build
if errorlevel 1 (
    echo [ERREUR] La compilation du frontend a echoue.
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