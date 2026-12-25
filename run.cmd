@echo off
rem Builds Reelwright Studio and starts it. Progress shows in this window and is saved to run.log.
rem   run.cmd            build, then start the app
rem   run.cmd selftest   build, then run the scripted self-test and exit
setlocal
cd /d "%~dp0"
set "LOG=%~dp0run.log"
> "%LOG%" echo Reelwright Studio run log
>> "%LOG%" echo started %date% %time%

where cargo >nul 2>nul
if errorlevel 1 (
  >> "%LOG%" echo ERROR cargo-not-found
  echo Rust was not found. Install it from https://rustup.rs and run this again.
  pause
  exit /b 1
)
>> "%LOG%" 2>&1 cargo --version
>> "%LOG%" 2>&1 rustc -vV
where ffmpeg >nul 2>nul
if errorlevel 1 (
  >> "%LOG%" echo NOTE ffmpeg-not-found
  echo Note: ffmpeg was not found. The app runs without it, but exporting a video needs it.
) else (
  >> "%LOG%" echo ffmpeg found
)

echo Building. The first build downloads and compiles everything, which takes several minutes.
>> "%LOG%" echo BUILD START
powershell -NoProfile -Command "cmd /c 'cargo build -p reelwright --color never 2>&1' | ForEach-Object { Write-Host $_; Add-Content -LiteralPath $env:LOG -Value $_ -Encoding UTF8 }; exit $LASTEXITCODE"
if errorlevel 1 (
  >> "%LOG%" echo BUILD FAILED
  echo.
  echo The build failed. The messages above are also in run.log.
  pause
  exit /b 1
)
>> "%LOG%" echo BUILD OK

if /i "%~1"=="selftest" goto selftest

>> "%LOG%" echo APP START
echo Starting Reelwright Studio. Close its window to end.
"%~dp0target\debug\reelwright.exe"
>> "%LOG%" echo APP EXIT %errorlevel%
exit /b 0

:selftest
set "REELWRIGHT_SELFTEST=1"
set "REELWRIGHT_DATA_DIR=%TEMP%\reelwright-selftest"
>> "%LOG%" echo SELFTEST START
"%~dp0target\debug\reelwright.exe" >> "%LOG%" 2>&1
>> "%LOG%" echo SELFTEST EXIT %errorlevel%
exit /b 0
