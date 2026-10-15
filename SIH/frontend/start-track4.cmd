
@echo off
setlocal

set "BACKEND_DIR=%~dp0..\backend\Track4"
set "PYTHON_EXE=%~dp0..\..\venv\Scripts\python.exe"

if not exist "%PYTHON_EXE%" (
  echo Track 4 startup failed: root virtual environment Python was not found.
  exit /b 1
)

if not exist "%BACKEND_DIR%\app\main.py" (
  echo Track 4 startup failed: backend application was not found.
  exit /b 1
)

pushd "%BACKEND_DIR%" || exit /b 1
"%PYTHON_EXE%" -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
set "EXIT_CODE=%ERRORLEVEL%"
popd

exit /b %EXIT_CODE%
