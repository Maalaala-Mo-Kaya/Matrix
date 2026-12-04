@echo off
rem One time: download the prospectus photo reader's models (PP-OCRv6, about 36 MB) into backend\ocr_models.
rem Needs the backend's `ocr` dependency group (installed by `uv sync`, which setup.bat runs).
setlocal
set "UV=uv"
where uv >nul 2>nul || set "UV=%APPDATA%\Python\Python315\Scripts\uv.exe"
cd /d "%~dp0..\backend" || exit /b 1
"%UV%" run python -m app.ocr.reader
exit /b %ERRORLEVEL%
