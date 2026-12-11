@echo off
setlocal
title Front Page
cd /d "%~dp0"
rem Close any older Front Page still running on port 8765, so the new version can start.
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":8765 .*LISTENING"') do (
  echo Closing an older Front Page that was still running...
  taskkill /PID %%p /F >nul 2>&1
)
set "PY="
if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" set "PY=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if not defined PY if exist "%~dp0..\baseball-picker\.venv-ml\Scripts\python.exe" set "PY=%~dp0..\baseball-picker\.venv-ml\Scripts\python.exe"
if not defined PY where py >nul 2>nul && set "PY=py -3"
if not defined PY where python >nul 2>nul && set "PY=python"
if not defined PY (
  echo Front Page needs Python 3. Install it from python.org, then run this again.
  pause
  exit /b 1
)
%PY% "%~dp0frontpage.py"
if errorlevel 1 pause
