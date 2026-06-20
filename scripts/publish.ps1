param(
    [string]$OutputRoot = "$(Join-Path $PSScriptRoot '..\release')",
    [switch]$SkipFrontendBuild
)

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$publishRoot = Join-Path $OutputRoot "TeleVault"
$backendSource = Join-Path $repoRoot "backend"
$frontendSource = Join-Path $repoRoot "frontend"
$launcherSource = Join-Path $repoRoot "launcher"
$buildDir = Join-Path $repoRoot ".build"
$venvDir = Join-Path $buildDir "launcher-venv"
$pythonExe = Join-Path $venvDir "Scripts\python.exe"
$launcherScript = Join-Path $launcherSource "launcher.py"

function Ensure-PythonVenv {
    if (-not (Test-Path $pythonExe)) {
        New-Item -ItemType Directory -Force -Path $buildDir | Out-Null
        py -3.11 -m venv $venvDir
    }

    & $pythonExe -m pip install --upgrade pip setuptools wheel
    & $pythonExe -m pip install --upgrade --force-reinstall -r (Join-Path $backendSource "requirements.txt")
    & $pythonExe -m pip install --upgrade pyinstaller
}

function Ensure-FrontendBuild {
    if ($SkipFrontendBuild) {
        return
    }

    Push-Location $frontendSource
    try {
        npm run build
    }
    finally {
        Pop-Location
    }
}

if (-not (Get-Command py -ErrorAction SilentlyContinue)) {
    throw "Python launcher 'py' was not found. Install Python 3.11+ on the build machine."
}

Ensure-FrontendBuild
Ensure-PythonVenv

New-Item -ItemType Directory -Force -Path $publishRoot | Out-Null
$publishedExe = Join-Path $publishRoot "TeleVaultLauncher.exe"
Get-Process TeleVaultLauncher -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
$lockedProcesses = Get-CimInstance Win32_Process |
    Where-Object { $_.ExecutablePath -eq $publishedExe -or ($_.CommandLine -and $_.CommandLine.Contains($publishedExe)) }
foreach ($process in $lockedProcesses) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 500
if (Test-Path $publishedExe) {
    Remove-Item -LiteralPath $publishedExe -Force
}

$specArgs = @(
    "--noconfirm",
    "--clean",
    "--onefile",
    "--name",
    "TeleVaultLauncher",
    "--distpath",
    $publishRoot,
    "--workpath",
    (Join-Path $buildDir "pyinstaller-work"),
    "--specpath",
    (Join-Path $buildDir "pyinstaller-spec"),
    "--collect-all",
    "fastapi",
    "--collect-all",
    "uvicorn",
    "--collect-all",
    "telethon",
    "--collect-all",
    "sqlmodel",
    "--collect-all",
    "sqlalchemy",
    "--collect-all",
    "aiosqlite",
    "--collect-all",
    "starlette",
    "--collect-all",
    "pydantic",
    "--collect-all",
    "pydantic_core",
    "--collect-all",
    "dotenv",
    "--collect-all",
    "rsa",
    "--collect-all",
    "yaml",
    "--collect-all",
    "httptools",
    "--collect-all",
    "watchfiles",
    "--collect-all",
    "websockets",
    "--hidden-import",
    "uvicorn.protocols.http.auto",
    "--hidden-import",
    "uvicorn.protocols.websockets.auto",
    "--hidden-import",
    "uvicorn.lifespan.on",
    "--add-data",
    "$backendSource;backend",
    "--add-data",
    "$frontendSource\dist;frontend\dist",
    $launcherScript
)

& $pythonExe -m PyInstaller @specArgs

if (-not (Test-Path $publishedExe)) {
    throw "Publish failed: $publishedExe was not created."
}

Write-Host "Published single-file executable: $publishedExe"
