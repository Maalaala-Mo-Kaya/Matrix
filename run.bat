@echo off
setlocal

rem Single entrypoint for Sched Matrix:
rem   run.bat                  Start backend + frontend (ports from .env)
rem   run.bat --setup [args]   Run one-shot setup (scripts\setup.ps1)
rem   run.bat --migrate        Apply pending Alembic migrations (alembic upgrade head)
rem   run.bat --seed [args]    Seed dev admin & sample campus data (app.cli seed)
rem   run.bat --help           Show usage

if /i "%~1"=="--setup" goto do_setup
if /i "%~1"=="--migrate" goto do_migrate
if /i "%~1"=="--seed" goto do_seed
if /i "%~1"=="--help" goto show_help
if /i "%~1"=="-h" goto show_help

rem --- Setup done? -------------------------------------------------------
if not exist "%~dp0backend\.env" goto need_setup
if not exist "%~dp0frontend\.env" goto need_setup
if not exist "%~dp0frontend\node_modules" goto need_setup
if not exist "%~dp0backend\.venv" goto need_setup

call :init_tools
call :check_pg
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
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\run.ps1" -Uv "%UV%" %*
exit /b %ERRORLEVEL%

:do_setup
shift
set "SETUP_ARGS="
:collect_setup
if "%~1"=="" goto run_setup
set "SETUP_ARGS=%SETUP_ARGS% %1"
shift
goto collect_setup
:run_setup
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"%SETUP_ARGS%
exit /b %ERRORLEVEL%

:do_migrate
if not exist "%~dp0backend\.env" goto need_setup
if not exist "%~dp0backend\.venv" goto need_setup
call :init_tools
call :check_pg
if errorlevel 1 goto db_down
pushd "%~dp0backend"
"%UV%" run alembic upgrade head
set "MIG_ERR=%ERRORLEVEL%"
popd
exit /b %MIG_ERR%

:do_seed
if not exist "%~dp0backend\.env" goto need_setup
if not exist "%~dp0backend\.venv" goto need_setup
call :init_tools
call :check_pg
if errorlevel 1 goto db_down
shift
set "SEED_ARGS="
:collect_seed
if "%~1"=="" goto run_seed
set "SEED_ARGS=%SEED_ARGS% %1"
shift
goto collect_seed
:run_seed
pushd "%~dp0backend"
"%UV%" run python -m app.cli seed%SEED_ARGS%
set "SEED_ERR=%ERRORLEVEL%"
popd
exit /b %SEED_ERR%

:show_help
echo.
echo Usage:
echo   run.bat [run-options]       Start backend and frontend (reads ports from frontend\.env; defaults: 8000 / 5173)
echo                               Optional: -BackendPort ^<port^> -FrontendPort ^<port^>
echo   run.bat --setup [args]      One-time setup (DB, deps, .env, admin)
echo                               Optional: -DbName ^<n^> -DbHost ^<h^> -DbPort ^<p^> -PgUser ^<u^>
echo                                         -BackendPort ^<p^> -FrontendPort ^<p^> -SampleData -DevAdmin
echo   run.bat --migrate           Apply pending Alembic migrations (alembic upgrade head)
echo   run.bat --seed [args]       Seed dev admin and sample campus (ENV=dev only)
echo                               Optional: --reset --large --seed ^<n^>
echo   run.bat --help              Show this help message
echo.
exit /b 0

:init_tools
set "UV=uv"
where uv >nul 2>&1
if errorlevel 1 set "UV=%APPDATA%\Python\Python315\Scripts\uv.exe"
exit /b 0

:check_pg
set "PGHOST_ENV=127.0.0.1"
set "PGPORT_ENV=5432"
for /f "usebackq tokens=1,2 delims=:" %%a in (`powershell -NoProfile -Command "$u=(Select-String -Path '%~dp0backend\.env' -Pattern '^DATABASE_URL=' | Select-Object -First 1).Line; if ($u -match '@([^:/]+):(\d+)/') { Write-Output ($matches[1]+':'+$matches[2]) }"`) do (
  set "PGHOST_ENV=%%a"
  set "PGPORT_ENV=%%b"
)
powershell -NoProfile -Command "try { $c = [System.Net.Sockets.TcpClient]::new('%PGHOST_ENV%', %PGPORT_ENV%); $c.Close() } catch { exit 1 }"
exit /b %ERRORLEVEL%

:need_setup
echo.
echo Run "run.bat --setup" first.
exit /b 1

:db_down
echo.
echo PostgreSQL is not ready on %PGHOST_ENV%:%PGPORT_ENV%.
echo Start the postgresql service from an administrator shell.
exit /b 1

:no_head
echo.
echo Could not read the Alembic head revision. Check the backend setup.
exit /b 1

:pending
echo.
echo Database revision: %CURRENT%
echo Head revision:     %HEADS%
echo A migration is pending. Run "run.bat --migrate" (or apply backend\sql\*.sql) before starting.
exit /b 1
