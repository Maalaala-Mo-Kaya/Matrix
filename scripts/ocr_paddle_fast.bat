@echo off
rem PaddleOCR-VL-1.6 on CPU through llama.cpp (quantized GGUF, all cores). Report: docs\ocr\out\report.md
rem First run downloads (once, into scripts\ocr\llama and scripts\ocr\models):
rem   llama-b12966-bin-win-cpu-x64.zip (25.6 MB, github.com/ggml-org/llama.cpp)
rem   PaddleOCR-VL-1.6-GGUF.gguf (936 MB) + PaddleOCR-VL-1.6-GGUF-mmproj.gguf (882 MB), huggingface.co/PaddlePaddle/PaddleOCR-VL-1.6-GGUF
rem Optional: set OCR_ONLY=bsit to run one photo.
setlocal
cd /d "%~dp0.."
set LL=scripts\ocr\llama
set MD=scripts\ocr\models
set HF=https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.6-GGUF/resolve/main
if not exist "%MD%" mkdir "%MD%"
if not exist "%LL%\llama-server.exe" (
  if not exist "%LL%" mkdir "%LL%"
  curl -L -o "%LL%\llama.zip" https://github.com/ggml-org/llama.cpp/releases/download/b12966/llama-b12966-bin-win-cpu-x64.zip || goto :fail
  powershell -NoProfile -Command "Expand-Archive -Force '%LL%\llama.zip' '%LL%'" || goto :fail
)
if not exist "%MD%\model.gguf" curl -L -o "%MD%\model.gguf" %HF%/PaddleOCR-VL-1.6-GGUF.gguf || goto :fail
if not exist "%MD%\mmproj.gguf" curl -L -o "%MD%\mmproj.gguf" %HF%/PaddleOCR-VL-1.6-GGUF-mmproj.gguf || goto :fail
set UV=C:\Users\Admin\AppData\Roaming\Python\Python315\Scripts\uv.exe
set VENV=scripts\ocr\.venv
set PYTHONUTF8=1
set PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True
set OMP_NUM_THREADS=%NUMBER_OF_PROCESSORS%
if not exist "%VENV%\Scripts\python.exe" "%UV%" venv --python 3.12 "%VENV%" || goto :fail
"%UV%" pip install --python "%VENV%\Scripts\python.exe" paddlepaddle==3.2.1 "paddleocr[doc-parser]>=3.6.0" || goto :fail
if not exist docs\ocr\out mkdir docs\ocr\out
start "llama-server" /b "%LL%\llama-server.exe" -m "%MD%\model.gguf" --mmproj "%MD%\mmproj.gguf" --port 8080 --host 127.0.0.1 --temp 0 -t %NUMBER_OF_PROCESSORS% > docs\ocr\llama.log 2>&1
set /a n=0
:wait
set /a n+=1
if %n% gtr 60 goto :fail
curl -s http://127.0.0.1:8080/health | findstr /i "ok" >nul && goto :ready
ping -n 3 127.0.0.1 >nul
goto :wait
:ready
set OCR_LLAMA_URL=http://127.0.0.1:8080/v1
"%VENV%\Scripts\python.exe" -X faulthandler scripts\ocr\spike.py docs\ocr\samples docs\ocr\out
echo python exit code %ERRORLEVEL%
taskkill /im llama-server.exe /f >nul 2>&1
exit /b 0
:fail
taskkill /im llama-server.exe /f >nul 2>&1
echo FAILED, see docs\ocr\llama.log
exit /b 1
