@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "FCBIN="
if defined EKSEN_FREECAD_BIN (
    set "PICK=%EKSEN_FREECAD_BIN%"
    goto :resolve
)

rem Prefer an installed 1.x release over older side-by-side versions.
for /d %%D in (
    "%ProgramW6432%\FreeCAD 1*"
    "%ProgramFiles%\FreeCAD 1*"
    "%LOCALAPPDATA%\Programs\FreeCAD 1*"
    "%ProgramFiles%\FreeCAD*"
    "%LOCALAPPDATA%\Programs\FreeCAD*"
    "%LOCALAPPDATA%\FreeCAD*"
    "%~dp0FreeCAD*"
    "%~dp0..\FreeCAD*"
) do (
    if exist "%%~fD\bin\FreeCAD.pyd" if exist "%%~fD\bin\python.exe" (
        set "FCBIN=%%~fD\bin"
        goto :run
    )
)
echo FreeCAD 1.0+ bulunamadi.

:prompt
set "PICK="
set /p "PICK=FreeCAD.exe yolunu veya kurulum klasorunu girin. Cikis icin Enter: "
if not defined PICK goto :cancel

:resolve
set "PICK=%PICK:"=%"
if not defined PICK goto :cancel
for %%F in ("%PICK%") do set "PARENT=%%~dpF"
for %%D in ("%PICK%\bin" "%PICK%" "%PARENT%.") do (
    if exist "%%~fD\FreeCAD.pyd" if exist "%%~fD\python.exe" (
        set "FCBIN=%%~fD"
        goto :run
    )
)
echo Bu konumda FreeCAD ve birlikte gelen python.exe bulunamadi.
goto :prompt

:run
set "EKSEN_FREECAD_BIN=%FCBIN%"
set "PATH=%FCBIN%;%PATH%"
set "PYTHONHOME="
set "PYTHONPATH="
"%FCBIN%\python.exe" -B -s "server.py" %*
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" (
    echo Eksen hata kodu %RC%
    pause
)
popd
exit /b %RC%

:cancel
popd
exit /b 1
