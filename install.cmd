@echo off
setlocal EnableExtensions
chcp 65001 >nul
title ALCleaner - asennus
cd /d "%~dp0"

rem ---------------------------------------------------------------------------
rem  ALCleaner - asennusskripti
rem  Lataa tarvittaessa Node.js:n, rakentaa sovelluksen lähdekoodista, asentaa
rem  sen kansioon %LOCALAPPDATA%\Programs\ALCleaner ja luo pikakuvakkeet
rem  työpöydälle ja Käynnistä-valikkoon. Järjestelmänvalvojan oikeuksia ei tarvita.
rem
rem  Poisto: uninstall.cmd tai Asetukset > Sovellukset > ALCleaner
rem  Käyttö: install.cmd          (kysyy lopuksi käynnistetäänkö)
rem          install.cmd /quiet   (ei kysymyksiä)
rem ---------------------------------------------------------------------------

set "INSTALLDIR=%LOCALAPPDATA%\Programs\ALCleaner"
set "UNINSTKEY=HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\ALCleaner"

echo.
echo  =============================================
echo    ALCleaner - asennus
echo  =============================================
echo.

rem Node.js tarvitaan vain sovelluksen rakentamiseen. Jos sitä ei ole (tai se on
rem liian vanha), ladataan kannettava versio kansioon .tools\node. Järjestelmään
rem ei asenneta mitään.
echo  [1/5] Tarkistetaan Node.js...
set "NODEDIR=%~dp0.tools\node"
if exist "%NODEDIR%\node.exe" goto :use_portable_node
where node >nul 2>&1
if errorlevel 1 goto :no_node
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=12)||(a===20&&b>=19)?0:1)"
if errorlevel 1 goto :old_node
goto :node_ready

:old_node
echo        Koneen Node.js-versio on liian vanha.
goto :download_node
:no_node
echo        Node.js:ää ei löytynyt koneelta.
:download_node
echo        Ladataan Node.js automaattisesti, vain tätä asennusta varten.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\get-node.ps1" -Dest "%NODEDIR%"
if errorlevel 1 goto :fail
:use_portable_node
set "PATH=%NODEDIR%;%PATH%"
:node_ready
for /f "delims=" %%v in ('node --version') do set "NODEVER=%%v"
echo        Käytetään Node.js %NODEVER%.
echo.

echo  [2/5] Asennetaan riippuvuudet...
if exist "node_modules\electron\package.json" (
  echo        Riippuvuudet on jo asennettu.
) else (
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto :fail
)
rem Electron lataa ohjelmatiedostonsa vasta erikseen pyydettäessä (ei npm-asennuksessa).
if not exist "node_modules\electron\dist\electron.exe" (
  echo        Ladataan Electron...
  node "node_modules\electron\install.js"
  if errorlevel 1 goto :fail
)

echo.
echo  [3/5] Rakennetaan sovellus...
call npm run pack
if errorlevel 1 goto :fail
if not exist "release\win-unpacked\ALCleaner.exe" goto :fail

echo.
echo  [4/5] Kopioidaan tiedostot kansioon %INSTALLDIR%
taskkill /im ALCleaner.exe /f >nul 2>&1
if exist "%INSTALLDIR%" rmdir /s /q "%INSTALLDIR%"
robocopy "release\win-unpacked" "%INSTALLDIR%" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto :fail
copy /y "uninstall.cmd" "%INSTALLDIR%\uninstall.cmd" >nul

echo.
echo  [5/5] Luodaan pikakuvakkeet ja rekisteröidään sovellus...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$exe = Join-Path $env:INSTALLDIR 'ALCleaner.exe';" ^
  "$sh = New-Object -ComObject WScript.Shell;" ^
  "foreach ($dir in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {" ^
  "  $l = $sh.CreateShortcut((Join-Path $dir 'ALCleaner.lnk'));" ^
  "  $l.TargetPath = $exe; $l.WorkingDirectory = $env:INSTALLDIR; $l.IconLocation = $exe + ',0';" ^
  "  $l.Description = 'ALCleaner - PC:n puhdistus ja optimointi'; $l.Save() }"
if errorlevel 1 goto :fail

for /f "tokens=2 delims=:, " %%v in ('findstr /c:"\"version\"" package.json') do set "APPVER=%%~v"
reg add "%UNINSTKEY%" /v DisplayName /d "ALCleaner" /f >nul
reg add "%UNINSTKEY%" /v DisplayVersion /d "%APPVER%" /f >nul
reg add "%UNINSTKEY%" /v Publisher /d "ALCleaner" /f >nul
reg add "%UNINSTKEY%" /v DisplayIcon /d "%INSTALLDIR%\ALCleaner.exe" /f >nul
reg add "%UNINSTKEY%" /v InstallLocation /d "%INSTALLDIR%" /f >nul
reg add "%UNINSTKEY%" /v UninstallString /d "\"%INSTALLDIR%\uninstall.cmd\"" /f >nul
reg add "%UNINSTKEY%" /v NoModify /t REG_DWORD /d 1 /f >nul
reg add "%UNINSTKEY%" /v NoRepair /t REG_DWORD /d 1 /f >nul

echo.
echo  =============================================
echo    Valmis! ALCleaner on asennettu.
echo    Pikakuvake on työpöydällä ja Käynnistä-valikossa.
echo  =============================================
echo.
if /i "%~1"=="/quiet" exit /b 0
choice /c KE /n /m "  Käynnistetäänkö ALCleaner nyt? [K]yllä / [E]i: "
if errorlevel 2 exit /b 0
start "" "%INSTALLDIR%\ALCleaner.exe"
exit /b 0

:fail
echo.
echo  [VIRHE] Asennus epäonnistui. Katso virheilmoitus yllä.
echo.
if /i not "%~1"=="/quiet" pause
exit /b 1
