@echo off
echo =======================================
echo Starting Task Manager (Backend + Frontend)
echo =======================================

echo Starting Backend Server on port 5000...
start "Task Manager - Backend" cmd /k "cd /d %~dp0task-manager\server && node index.js"

timeout /t 2 /nobreak >nul

echo Starting Frontend Vite App on port 5173...
start "Task Manager - Frontend" cmd /k "cd /d %~dp0task-manager\client && npm run dev"

echo.
echo Both servers started!
echo Frontend: http://localhost:5173
echo Backend:  http://localhost:5000
echo =======================================

