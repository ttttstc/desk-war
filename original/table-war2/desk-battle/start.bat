@echo off
cd /d "%~dp0"
start "desk-battle server" /min python -m http.server 8787 --bind 127.0.0.1
"%SystemRoot%\System32\timeout.exe" /t 2 /nobreak >nul
start "" http://localhost:8787/
