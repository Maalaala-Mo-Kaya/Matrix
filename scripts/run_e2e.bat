@echo off
rem DEV ONLY: run the Playwright end-to-end (E2E) UI tests in frontend\e2e.
rem Usage:  scripts\run_e2e.bat [playwright args]
rem   scripts\run_e2e.bat                   run every spec
rem   scripts\run_e2e.bat 01-auth           run only specs whose file name matches
rem   scripts\run_e2e.bat --headed          watch the browser while it runs
rem Needs the API (127.0.0.1:8002) and Vite (127.0.0.1:5173) running: start them with run.bat.
rem The tests create "QA ..." records and change data, so use simulated data only.
rem Screenshots go to docs\audit\screenshots and the raw results to docs\audit\results.jsonl.

setlocal
set "ROOT=%~dp0.."
set "CREDS=%ROOT%\backend\seed\dev_admin.local.json"

if not exist "%ROOT%\frontend\node_modules\@playwright\test" (
  echo Playwright is not installed. Run: cd frontend ^&^& npm install
  exit /b 1
)
if not exist "%CREDS%" (
  echo Missing backend\seed\dev_admin.local.json. Copy the .sample next to it and fill it in.
  exit /b 1
)

curl -sf -o nul http://127.0.0.1:8002/api/health
if errorlevel 1 (
  echo The API is not answering on http://127.0.0.1:8002. Start it with run.bat first.
  exit /b 1
)
curl -sf -o nul http://127.0.0.1:5173/
if errorlevel 1 (
  echo Vite is not answering on http://127.0.0.1:5173. Start it with run.bat first.
  echo If run.bat is running, Vite may be bound to IPv6 only: start it with  npx vite --host 127.0.0.1
  exit /b 1
)

rem The password goes into an environment variable for this window only; it is never printed.
for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "(Get-Content -Raw -Encoding UTF8 $env:CREDS | ConvertFrom-Json).password"`) do set "MATRIX_PW=%%P"
if not defined MATRIX_PW (
  echo Could not read the dev password from backend\seed\dev_admin.local.json.
  exit /b 1
)

rem Start each run with an empty results file so the summary covers this run only.
type nul > "%ROOT%\docs\audit\results.jsonl"

pushd "%ROOT%\frontend"
call npx playwright test -c e2e/playwright.config.ts %*
set "RC=%ERRORLEVEL%"
popd
set "MATRIX_PW="

rem One summary line plus the failing checks only (the real result: each test wraps many logged checks).
echo.
set "RESULTS=%ROOT%\docs\audit\results.jsonl"
powershell -NoProfile -Command "$r = Get-Content -Encoding UTF8 $env:RESULTS | ForEach-Object { $_ | ConvertFrom-Json } | Where-Object { -not $_.kind }; $f = @($r | Where-Object { -not $_.ok }); 'SUMMARY {0}/{1} PASS' -f ($r.Count - $f.Count), $r.Count; $f | ForEach-Object { 'FAIL [{0}] {1} - {2}' -f $_.area, $_.name, $_.note }; if ($f.Count) { exit 1 }"
if errorlevel 1 set "RC=1"

echo.
set "ANSWER="
set /p "ANSWER=Reset the database to fresh simulation data now? (y/N): "
if /i "%ANSWER%"=="y" (
  call "%~dp0sim_reset.bat"
  if not errorlevel 1 call "%~dp0sim_inject.bat"
)

exit /b %RC%
