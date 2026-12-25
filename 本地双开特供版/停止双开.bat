@echo off
chcp 65001 >nul
cd /d "%~dp0"
python "%~dp0local_double_launcher.py" --stop
pause
