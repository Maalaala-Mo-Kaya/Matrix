@echo off
rem Open psql on the local Sched Matrix database.
rem Usage:  scripts\psql.bat [user] [database] [extra psql args...]
rem   scripts\psql.bat                        -> Admin on matrix
rem   scripts\psql.bat postgres postgres      -> postgres superuser (role/database tasks)
rem   scripts\psql.bat claude_ro postgres     -> claude_ro on postgres
rem   scripts\psql.bat Admin matrix -c "select 1"
rem Passwords come from the pgpass file, never from this script.

setlocal
chcp 65001 >nul

if not defined PGPASSFILE set "PGPASSFILE=%USERPROFILE%\.postgres\pgpass.conf"
if not defined PSQL set "PSQL=C:\Program Files\PostgreSQL\19\bin\psql.exe"

set "PGUSER_ARG=%~1"
if "%PGUSER_ARG%"=="" set "PGUSER_ARG=Admin"
set "PGDB_ARG=%~2"
if "%PGDB_ARG%"=="" set "PGDB_ARG=matrix"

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
if not exist "%PGPASSFILE%" echo Note: pgpass file not found at "%PGPASSFILE%"; psql will ask for the password.

rem Always 127.0.0.1: "localhost" resolves to ::1, which the pgpass lines do not match.
"%PSQL%" -h 127.0.0.1 -p 5432 -U %PGUSER_ARG% -d %PGDB_ARG%%EXTRA%
exit /b %ERRORLEVEL%
