@echo off
rem Line OCR spike: PP-OCRv5 det + rec only (no table or layout models); rows rebuilt from line positions.
rem Uses the venv from ocr_paddle_fast.bat. Variants: mobile, server (Paddle), rapid-v5, rapid-v6 (ONNX Runtime). Optional: set OCR_ONLY=bsit, set OCR_VARIANTS=rapid-v5.
rem Report: docs\ocr\lines\report.md, with a score per photo that has docs\ocr\reference\<name>.csv.
setlocal
cd /d "%~dp0.."
set PY=scripts\ocr\.venv\Scripts\python.exe
if not exist "%PY%" (echo Run scripts\ocr_paddle_fast.bat once first to create the OCR venv. & exit /b 1)
set PYTHONUTF8=1
set PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True
if "%OCR_VARIANTS%"=="" set OCR_VARIANTS=mobile server
set OUT=docs\ocr\lines
if not exist %OUT% mkdir %OUT%
echo # Line OCR spike> %OUT%\report.md
for %%V in (%OCR_VARIANTS%) do (
  "%PY%" scripts\ocr\lines.py docs\ocr\samples %OUT% %%V "%OCR_ONLY%" || echo variant %%V failed>> %OUT%\report.md
  for %%R in (docs\ocr\reference\*.csv) do (
    if exist "%OUT%\%%V\%%~nR.md" (
      echo.>> %OUT%\report.md
      echo Score %%V %%~nR:>> %OUT%\report.md
      "%PY%" scripts\ocr\rows.py score "%%R" "%OUT%\%%V\%%~nR.md" >> %OUT%\report.md
    )
  )
)
type %OUT%\report.md
