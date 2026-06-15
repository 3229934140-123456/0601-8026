@echo off
echo ========================================
echo SSL证书管理系统 - 启动脚本
echo ========================================
echo.

echo [1/3] 启动后端服务...
start "SSL Cert Manager Backend" cmd /k "cd /d %~dp0backend && npm start"

echo 等待后端服务启动...
timeout /t 5 /nobreak > nul

echo.
echo [2/3] 启动前端服务...
start "SSL Cert Manager Frontend" cmd /k "cd /d %~dp0frontend && npm start"

echo.
echo [3/3] 系统启动中...
echo 后端地址: http://localhost:3001
echo 前端地址: http://localhost:3000
echo.
echo 请在浏览器中访问: http://localhost:3000
echo.
pause
