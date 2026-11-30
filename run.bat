@echo off
setlocal

rem Checks PostgreSQL and migrations, then starts the FastAPI backend (port 8002)
rem and the Vite frontend in their own windows.
rem Never applies migrations: schema changes are reviewed SQL applied by hand.

rem --- Setup done? -------------------------------------------------------
if not exist "%~dp0backend\.env" goto need_setup
if not exist "%~dp0frontend\.env" goto need_setup
if not exist "%~dp0frontend\node_modules" goto need_setup
if not exist "%~dp0backend\.venv" goto need_setup

rem --- Tools -------------------------------------------------------------
if not defined PGPASSFILE set "PGPASSFILE=%USERPROFILE%\.postgres\pgpass.conf"
if not defined PGBIN set "PGBIN=C:\Program Files\PostgreSQL\19\bin"

set "UV=uv"
where uv >nul 2>&1
if errorlevel 1 set "UV=%APPDATA%\Python\Python315\Scripts\uv.exe"

rem --- PostgreSQL --------------------------------------------------------
"%PGBIN%\pg_isready.exe" -h 127.0.0.1 -p 5432
if errorlevel 1 goto db_down

rem --- Migrations (check only) ------------------------------------------
set "CURRENT="
set "HEADS="
set "HEAD_REV="
pushd "%~dp0backend"
for /f "usebackq delims=" %%i in (`"%UV%" run alembic current 2^>nul`) do set "CURRENT=%%i"
for /f "usebackq delims=" %%i in (`"%UV%" run alembic heads 2^>nul`) do set "HEADS=%%i"
popd

rem "alembic heads" prints "<revision> (head)"; keep just the revision id.
for /f "tokens=1" %%h in ("%HEADS%") do set "HEAD_REV=%%h"
if not defined HEAD_REV goto no_head

rem Pending unless the database's current revision line contains the head id.
echo %CURRENT% | find "%HEAD_REV%" >nul
if errorlevel 1 goto pending

rem --- Start -------------------------------------------------------------
echo Starting Backend ...
start "Backend" /d "%~dp0backend" cmd /k ""%UV%" run fastapi dev main.py --port 8002 --host 127.0.0.1"

echo Starting Frontend ...
start "Frontend" /d "%~dp0frontend" cmd /k npm run dev
goto :eof

:need_setup
echo.
echo Run setup.bat first.
exit /b 1

:db_down
echo.
echo PostgreSQL is not ready on 127.0.0.1:5432.
echo Start the postgresql-x64-19 service from an administrator shell:
echo   net start postgresql-x64-19
exit /b 1

:no_head
echo.
echo Could not read the Alembic head revision. Check the backend setup.
exit /b 1

:pending
echo.
echo Database revision: %CURRENT%
echo Head revision:     %HEADS%
echo A migration is pending. Review and apply it (backend\sql\*.sql) before starting.
exit /b 1
