@echo off
setlocal
cd /d "%~dp0"

echo Starting infrastructure services...
docker compose up -d postgres redis kafka

if not exist "backend\.venv\Scripts\python.exe" (
  echo Creating backend virtual environment...
  py -3 -m venv backend\.venv
  call backend\.venv\Scripts\activate.bat
  python -m pip install --upgrade pip
  python -m pip install -r backend\requirements.txt
) else (
  call backend\.venv\Scripts\activate.bat
)

start "SIH Backend" /D "%~dp0backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8204"
start "SIH Frontend" /D "%~dp0frontend" cmd /k "npm install && npm run dev"

endlocal
