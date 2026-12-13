@echo off
cd /d "%~dp0"
set "PY_EXE=python"
if exist ".venv\Scripts\python.exe" (
  set "PY_EXE=.venv\Scripts\python.exe"
) else if exist "..\03-local-worker\.venv\Scripts\python.exe" (
  set "PY_EXE=..\03-local-worker\.venv\Scripts\python.exe"
)
echo Iniciando Jarvis PC Monitor em http://127.0.0.1:8765 (%PY_EXE%) ...
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:8765"
"%PY_EXE%" -m app.main
pause
