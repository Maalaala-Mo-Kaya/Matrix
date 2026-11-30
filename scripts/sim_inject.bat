@echo off
rem DEV ONLY: generate a large fictional campus and load it into the database.
rem Usage:  scripts\sim_inject.bat [--rooms N] [--faculty N] [--students N] [--seed N] [--force-append]
rem Needs ENV=dev and empty school tables (run scripts\sim_reset.bat first for a clean slate).
rem The password comes from the pgpass file, never from this script.

setlocal

if not defined PGPASSFILE set "PGPASSFILE=%USERPROFILE%\.postgres\pgpass.conf"

set "UV=uv"
where uv >nul 2>&1
if errorlevel 1 set "UV=%APPDATA%\Python\Python315\Scripts\uv.exe"

pushd "%~dp0..\backend"
"%UV%" run python -m app.cli simulate --load %*
set "RC=%ERRORLEVEL%"
popd
exit /b %RC%
