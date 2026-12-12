@echo off
rem Starts Secretary in a window of its own.
start "" "%~dp0python\pythonw.exe" "%~dp0app\server.py"
