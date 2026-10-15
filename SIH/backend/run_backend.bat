@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  .venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8204
) else (
  py -3 -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8204
)
