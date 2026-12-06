@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = Split-Path -Parent '%~f0';" ^
  "$shell = New-Object -ComObject WScript.Shell;" ^
  "$link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Focus Forge.lnk'));" ^
  "$link.TargetPath = Join-Path $dir 'start.bat';" ^
  "$link.WorkingDirectory = $dir;" ^
  "$link.IconLocation = (Join-Path $dir 'icons\icon.ico') + ',0';" ^
  "$link.Description = 'Focus Forge - Pomodoro timer';" ^
  "$link.Save();" ^
  "Write-Host 'Shortcut created on your Desktop.'"
pause
