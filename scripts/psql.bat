@echo off
rem Open psql on the local Sched Matrix database.
rem Usage:  scripts\psql.bat [user] [database] [extra psql args...]

setlocal
chcp 65001 >nul

if not defined PSQL (
  for /f "usebackq delims=" %%d in (`powershell -NoProfile -Command "Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+$' -and (Test-Path (Join-Path $_.FullName 'bin\psql.exe')) } | Sort-Object { [int]$_.Name } -Descending | Select-Object -First 1 -ExpandProperty FullName"`) do set "PSQL=%%d\bin\psql.exe"
)
if not defined PSQL set "PSQL=psql.exe"

set "PGHOST_ENV=127.0.0.1"
set "PGPORT_ENV=5432"
set "PGUSER_ENV=postgres"
set "PGDB_ENV=matrix"
if exist "%~dp0..\backend\.env" (
  for /f "usebackq tokens=1-4 delims=|" %%a in (`powershell -NoProfile -Command "$u=(Select-String -Path '%~dp0..\backend\.env' -Pattern '^DATABASE_URL=' | Select-Object -First 1).Line; if ($u -match '://([^:@/]+)(?::[^@]*)?@([^:/]+):(\d+)/([^\s?]+)') { Write-Output ($matches[1]+'|'+$matches[2]+'|'+$matches[3]+'|'+$matches[4]) }"`) do (
    set "PGUSER_ENV=%%a"
    set "PGHOST_ENV=%%b"
    set "PGPORT_ENV=%%c"
    set "PGDB_ENV=%%d"
  )
)

set "PGUSER_ARG=%~1"
if "%PGUSER_ARG%"=="" set "PGUSER_ARG=%PGUSER_ENV%"
set "PGDB_ARG=%~2"
if "%PGDB_ARG%"=="" set "PGDB_ARG=%PGDB_ENV%"

rem Collect everything after the first two arguments.
set "EXTRA="
shift
shift
:collect
if "%~1"=="" goto run
set EXTRA=%EXTRA% %1
shift
goto collect

:run
if not exist "%PSQL%" (
  echo psql not found at "%PSQL%". Set PSQL to its full path.
  exit /b 1
)

"%PSQL%" -h %PGHOST_ENV% -p %PGPORT_ENV% -U %PGUSER_ARG% -d %PGDB_ARG%%EXTRA%
exit /b %ERRORLEVEL%
