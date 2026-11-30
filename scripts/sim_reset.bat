@echo off
rem DEV ONLY: empty all school data (hard delete). Keeps the schema, the admin login,
rem alembic_version, security questions and the reference data (programs, semester types, unit rules).
rem Usage:  scripts\sim_reset.bat
rem Shows the table list and SQL first, then asks you to type RESET.

setlocal

if not defined PGPASSFILE set "PGPASSFILE=%USERPROFILE%\.postgres\pgpass.conf"

set "UV=uv"
where uv >nul 2>&1
if errorlevel 1 set "UV=%APPDATA%\Python\Python315\Scripts\uv.exe"

pushd "%~dp0..\backend"
"%UV%" run python -m app.cli reset-data --dry-run
if errorlevel 1 goto done

echo.
set "ANSWER="
set /p "ANSWER=Type RESET to continue: "
if not "%ANSWER%"=="RESET" (
  echo Cancelled. Nothing was changed.
  set "RC=1"
  goto done
)

"%UV%" run python -m app.cli reset-data --yes
set "RC=%ERRORLEVEL%"

:done
if not defined RC set "RC=%ERRORLEVEL%"
popd
exit /b %RC%
