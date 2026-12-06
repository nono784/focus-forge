@echo off
setlocal
title Focus Forge
cd /d "%~dp0"
set PORT=8420

start "" "http://localhost:%PORT%/"

where python >nul 2>nul
if %errorlevel%==0 goto use_python

where node >nul 2>nul
if %errorlevel%==0 goto use_node

echo.
echo   Python or Node.js was not found on this computer.
echo   You can still use the timer: double-click index.html
echo.
pause
exit /b 1

:use_python
python -m http.server %PORT% --bind 127.0.0.1
goto done

:use_node
node server.js
goto done

:done
echo.
echo   Server stopped.
pause
