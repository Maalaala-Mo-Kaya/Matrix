@echo off
rem Posts the sample prospectus photos (docs\ocr\samples) to the running API (start run.bat first)
rem and writes docs\ocr\api\report.md: time, rows, header and the score against docs\ocr\reference.
rem Signs in with backend\seed\dev_admin.local.json (never printed). Reads only; nothing is saved.
setlocal
set "ROOT=%~dp0.."
curl -sf -o nul http://127.0.0.1:8002/api/health
if errorlevel 1 (
  echo The API is not answering on http://127.0.0.1:8002. Start it with run.bat first.
  exit /b 1
)
"%ROOT%\backend\.venv\Scripts\python.exe" "%ROOT%\scripts\ocr\api_check.py" "%ROOT%\docs\ocr\samples" "%ROOT%\docs\ocr\reference" "%ROOT%\docs\ocr\api"
exit /b %ERRORLEVEL%
