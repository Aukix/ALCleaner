@echo off
setlocal EnableExtensions
chcp 65001 >nul
title ALCleaner - asennus
cd /d "%~dp0"

rem ---------------------------------------------------------------------------
rem  ALCleaner - asennusskripti
rem  Rakentaa sovelluksen lähdekoodista, asentaa sen kansioon
rem  %LOCALAPPDATA%\Programs\ALCleaner ja luo pikakuvakkeet työpöydälle
rem  ja Käynnistä-valikkoon. Järjestelmänvalvojan oikeuksia ei tarvita.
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

where node >nul 2>&1
if errorlevel 1 (
  echo  [VIRHE] Node.js puuttuu. Asenna Node.js 20 tai uudempi: https://nodejs.org
  echo.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node --version') do set "NODEVER=%%v"
echo  Node.js %NODEVER% löytyi.
echo.

echo  [1/4] Asennetaan riippuvuudet...
if exist "node_modules\electron\dist\electron.exe" (
  echo        Riippuvuudet on jo asennettu.
) else (
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto :fail
)

echo.
echo  [2/4] Rakennetaan sovellus...
call npm run pack
if errorlevel 1 goto :fail
if not exist "release\win-unpacked\ALCleaner.exe" goto :fail

echo.
echo  [3/4] Kopioidaan tiedostot kansioon %INSTALLDIR%
taskkill /im ALCleaner.exe /f >nul 2>&1
if exist "%INSTALLDIR%" rmdir /s /q "%INSTALLDIR%"
robocopy "release\win-unpacked" "%INSTALLDIR%" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto :fail
copy /y "uninstall.cmd" "%INSTALLDIR%\uninstall.cmd" >nul

echo.
echo  [4/4] Luodaan pikakuvakkeet ja rekisteröidään sovellus...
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
