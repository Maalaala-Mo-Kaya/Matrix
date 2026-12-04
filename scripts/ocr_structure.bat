@echo off
rem Classic PaddleOCR spike (PP-OCRv5 + PP-StructureV3 tables, CPU, no generative model).
rem Uses the venv from ocr_paddle_fast.bat (scripts\ocr\.venv). Models download once into %USERPROFILE%\.paddlex.
rem Optional: set OCR_ONLY=bsit to run one photo; set OCR_VARIANTS=mobile to run one variant.
rem Report: docs\ocr\structure\report.md, plus a score per photo that has docs\ocr\reference\<name>.csv.
setlocal
cd /d "%~dp0.."
set PY=scripts\ocr\.venv\Scripts\python.exe
if not exist "%PY%" (echo Run scripts\ocr_paddle_fast.bat once first to create the OCR venv. & exit /b 1)
set PYTHONUTF8=1
set PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True
if "%OCR_VARIANTS%"=="" set OCR_VARIANTS=mobile server
set OUT=docs\ocr\structure
if not exist %OUT% mkdir %OUT%
echo # Classic PaddleOCR spike> %OUT%\report.md
for %%V in (%OCR_VARIANTS%) do (
  "%PY%" scripts\ocr\structure.py docs\ocr\samples %OUT% %%V "%OCR_ONLY%" || echo variant %%V failed>> %OUT%\report.md
  for %%R in (docs\ocr\reference\*.csv) do (
    if exist "%OUT%\%%V\%%~nR\%%~nR.md" (
      echo.>> %OUT%\report.md
      echo Score %%V %%~nR:>> %OUT%\report.md
      "%PY%" scripts\ocr\rows.py score "%%R" "%OUT%\%%V\%%~nR\%%~nR.md" >> %OUT%\report.md
    )
  )
)
type %OUT%\report.md
