@echo off
cd /d "%~dp0"
echo Iniciando Jarvis PC Monitor em http://127.0.0.1:8765 ...
start "" http://127.0.0.1:8765
python -m app.main
pause
