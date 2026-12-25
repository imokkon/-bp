@echo off
chcp 65001 >nul
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python 3 not found. Please install Python 3.8+ and add it to PATH.
  pause
  exit /b 1
)
python "%~dp0local_double_launcher.py" --open
if errorlevel 1 pause
