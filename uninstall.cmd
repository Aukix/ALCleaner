@echo off
setlocal EnableExtensions
chcp 65001 >nul
title ALCleaner - poisto

rem Poistaa install.cmd:n asentaman ALCleanerin. Asetukset (%APPDATA%\ALCleaner) säilyvät.

set "INSTALLDIR=%LOCALAPPDATA%\Programs\ALCleaner"

echo.
choice /c KE /n /m "  Poistetaanko ALCleaner tältä koneelta? [K]yllä / [E]i: "
if errorlevel 2 exit /b 0

taskkill /im ALCleaner.exe /f >nul 2>&1

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "foreach ($dir in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {" ^
  "  Remove-Item -LiteralPath (Join-Path $dir 'ALCleaner.lnk') -ErrorAction SilentlyContinue }"

reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\ALCleaner" /f >nul 2>&1
rem Roskakorin pikavalikon komento (jos se otettiin käyttöön asetuksista)
reg delete "HKCU\Software\Classes\CLSID\{645FF040-5081-101B-9F08-00AA002F954E}\shell\ALCleanerEmpty" /f >nul 2>&1

echo.
echo  ALCleaner poistettu.
cd /d "%TEMP%"
rem Skripti voi sijaita poistettavassa kansiossa, joten kansio poistetaan viimeisenä.
(goto) 2>nul & rmdir /s /q "%INSTALLDIR%" & timeout /t 3 >nul
