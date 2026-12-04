@echo off
rem Tesseract spike: reads docs\ocr\samples with tesseract.js (WASM, no native install),
rem report in docs\ocr\tess\report.md. Safe to re-run.
setlocal
cd /d "%~dp0\ocr\tess"
call npm install --no-audit --no-fund || goto :fail
node spike.mjs ..\..\..\docs\ocr\samples ..\..\..\docs\ocr\tess
echo node exit code %ERRORLEVEL%
exit /b 0
:fail
echo install failed
exit /b 1
