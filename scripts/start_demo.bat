@echo off
TITLE Risk-Aware Autonomous AI Web Agent Launcher
COLOR 0A

echo ===============================================================================
echo     RISK-AWARE AUTONOMOUS AI WEB AGENT WITH HUMAN-IN-THE-LOOP CONTROL
echo                     Complete Academic Demonstration Launcher
echo ===============================================================================
echo.

cd /d "%~dp0\.."

echo [*] Initializing Database Schema & Seeds...
node database/migrate.js
node database/seed.js
echo.

echo [*] Launching Microservice 1: Python FastAPI AI Service (Port 8000)...
start "AI Service [Port 8000]" cmd /k "cd ai_service && call venv\Scripts\activate 2>nul & python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

echo [*] Launching Microservice 2: Controlled Mock Applications (Port 4000)...
start "Mock Sites [Port 4000]" cmd /k "cd mock_sites && node server.js"

echo [*] Launching Microservice 3: Node.js Backend Orchestrator (Port 5000)...
start "Backend API [Port 5000]" cmd /k "cd backend && npm run dev"

echo [*] Launching Microservice 4: React.js Vite Frontend (Port 5173)...
start "Frontend Dashboard [Port 5173]" cmd /k "cd frontend && npm run dev"

echo.
echo [*] Waiting 5 seconds for services to bootstrap...
timeout /t 5 /nobreak >nul

echo [*] Opening Dashboard in default web browser...
start http://localhost:5173

echo.
echo ===============================================================================
echo  All 4 Microservices are running in dedicated windows!
echo  - Frontend Dashboard:    http://localhost:5173
echo  - Backend API & Gateway: http://localhost:5000
echo  - FastAPI AI Service:    http://localhost:8000
echo  - Mock Web Platforms:    http://localhost:4000
echo.
echo  Demo Credentials:
echo    Email:    student@demo.edu
echo    Password: Password@123
echo ===============================================================================
echo.
pause
