@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1

rem Optional Windows launcher. Eksen.cmd can run directly from source.
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%SystemRoot%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (
    echo The .NET Framework 4.x compiler was not found. Run Eksen.cmd instead. 1>&2
    popd
    exit /b 1
)

"%CSC%" /nologo /noconfig /target:exe /platform:anycpu /optimize+ /codepage:65001 ^
    /reference:System.dll /reference:System.Core.dll /reference:System.Windows.Forms.dll ^
    /win32icon:launcher\Eksen.ico /out:Eksen.exe launcher\EksenLauncher.cs
set "RC=%ERRORLEVEL%"
if "%RC%"=="0" echo Built Eksen.exe. Keep it beside server.py and the ui directory.
popd
exit /b %RC%
