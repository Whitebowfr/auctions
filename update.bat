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

REM Si des fichiers ont ete ajoutes ou modifies dans le depot (fichiers
REM deplaces par erreur, retouches...), on les met de cote pour que la
REM mise a jour ne puisse pas etre bloquee. Ils restent recuperables
REM avec "git stash list" puis "git stash pop".
echo [1/3] Verification des fichiers locaux...
git status --porcelain | findstr . >nul
if errorlevel 1 goto :pull
echo    Des fichiers ont ete ajoutes ou modifies : mise de cote
echo    automatique (git stash) pour ne pas bloquer la mise a jour.
git stash push -u -m "sauvegarde automatique update.bat"
if errorlevel 1 (
    echo [ERREUR] Impossible de mettre les fichiers locaux de cote.
    pause
    exit /b 1
)
echo    Fichiers mis de cote. Pour les recuperer plus tard :
echo    git stash list   puis   git stash pop

:pull
echo.
echo [2/3] Recuperation des dernieres modifications (git pull)...
git pull
if errorlevel 1 (
    echo.
    echo [ERREUR] Le "git pull" a echoue : le depot est peut-etre
    echo inaccessible. Verifiez la connexion, puis relancez ce script.
    pause
    exit /b 1
)

echo.
echo [3/3] Mise a jour des dependances du backend...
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
exit /b 0