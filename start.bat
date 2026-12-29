@echo off
REM ------------------------------------------------------------
REM Lance l'application "Gestionnaire de ventes aux encheres".
REM Le backend demarre et sert aussi le frontend compile sur
REM http://localhost:8080, puis le navigateur s'ouvre.
REM ------------------------------------------------------------
cd /d "%~dp0"

REM Premiere execution : installer les dependances du backend
if not exist backend\node_modules (
    echo Dependances absentes : installation en cours, patientez...
    pushd backend
    call npm install --omit=dev
    if errorlevel 1 (
        echo.
        echo [ERREUR] L'installation des dependances a echoue.
        popd
        pause
        exit /b 1
    )
    popd
)

cd backend

REM Le serveur tourne dans sa propre fenetre (logs visibles, Ctrl+C pour arreter)
start "Encheres - serveur" cmd /k "npx tsx server.ts"

REM Laisse le serveur le temps de demarrer avant d'ouvrir le navigateur
timeout /t 3 /nobreak >nul
start "" http://localhost:8080
exit