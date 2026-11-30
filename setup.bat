@echo off
rem One-shot setup (see SETUP.md). Switches: -SampleData -DevAdmin -DbName <n>
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" %*
exit /b %ERRORLEVEL%
