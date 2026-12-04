@echo off
rem OCR spike: PaddleOCR-VL-1.6 on CPU over docs\ocr\samples, report in docs\ocr\out\report.md
rem Separate venv (Python 3.12) so the backend's Python 3.14 is untouched. Safe to re-run.
setlocal
cd /d "%~dp0.."
set UV=C:\Users\Admin\AppData\Roaming\Python\Python315\Scripts\uv.exe
set VENV=scripts\ocr\.venv
set PYTHONUTF8=1
set PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True
if not exist "%VENV%\Scripts\python.exe" (
  "%UV%" venv --python 3.12 "%VENV%" || goto :fail
)
"%UV%" pip install --python "%VENV%\Scripts\python.exe" paddlepaddle==3.2.1 "paddleocr[doc-parser]>=3.6.0" || goto :fail
"%VENV%\Scripts\python.exe" scripts\ocr\spike.py docs\ocr\samples docs\ocr\out
echo Done. See docs\ocr\out\report.md
exit /b 0
:fail
echo SPIKE SETUP FAILED > docs\ocr\out_failed.txt
exit /b 1
