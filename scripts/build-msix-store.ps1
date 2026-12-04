# Builds the MSIX that is uploaded to Partner Center.
#
#   powershell -NoProfile -File scripts\build-msix-store.ps1
#
# Fill build/windows/msix/store.json first with the three values Partner Center
# gives you under Product identity. Everything else has a sensible default.
#
# The package is signed with -CertPath. For the Store the signature only has to
# be valid and to match Publisher; Microsoft re-signs the package with its own
# certificate before distributing it. A self-signed certificate whose subject is
# exactly the Publisher from store.json is enough.

[CmdletBinding()]
param(
    [string]$CertPath = "build\windows\store-test.pfx",
    [string]$CertPassword = "stefani-store",
    [string]$Arch = "amd64",
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root

$config = Get-Content "build\windows\msix\store.json" -Raw | ConvertFrom-Json
if (-not $config.identityName -or -not $config.publisher) {
    throw "Rellena identityName y publisher en build\windows\msix\store.json con los valores de Partner Center > Product identity."
}
if ($config.publisher -notmatch "^CN=") {
    throw "publisher debe empezar por 'CN=' (el valor del panel ya lo trae; no lo recortes)."
}
if ($config.version -notmatch "^\d+\.\d+\.\d+\.\d+$") {
    throw "version debe tener cuatro partes para MSIX, por ejemplo 1.0.0.0."
}

$manifest = Get-Content "build\windows\msix\app_manifest.template.xml" -Raw
$manifest = $manifest.Replace("@IDENTITY_NAME@", $config.identityName)
$manifest = $manifest.Replace("@PUBLISHER@", $config.publisher)
$manifest = $manifest.Replace("@VERSION@", $config.version)
$manifest = $manifest.Replace("@DISPLAY_NAME@", $config.displayName)
$manifest = $manifest.Replace("@PUBLISHER_DISPLAY_NAME@", $config.publisherDisplayName)
$manifest = $manifest.Replace("@DESCRIPTION@", $config.description)
Set-Content "build\windows\msix\AppxManifest.xml" -Value $manifest -Encoding UTF8
Write-Host "Manifest para $($config.identityName) $($config.version)"

if (-not $SkipBuild) {
    $semver = "v" + ($config.version -replace "\.0$", "")
    Write-Host "Compilando $semver"
    $env:VERSION = $semver
    wails3 build
    if ($LASTEXITCODE -ne 0) { throw "wails3 build falló." }
}

$out = "bin\STEFANI-$($config.version)-$Arch.msix"
$args = @(
    "tool", "msix",
    "--config", "build/config.yml",
    "--name", "stefani.exe",
    "--executable", "bin\stefani.exe",
    "--arch", $Arch,
    "--out", $out,
    "--icon", "build\appicon.png",
    "--manifest", "build\windows\msix\AppxManifest.xml",
    "--publisher", $config.publisher
)
if (Test-Path $CertPath) {
    $args += @("--cert", $CertPath, "--cert-password", $CertPassword)
}
wails3 @args
if ($LASTEXITCODE -ne 0) { throw "El empaquetado MSIX falló." }

if (-not (Test-Path $out)) { throw "No se generó $out." }
$size = [math]::Round((Get-Item $out).Length / 1MB, 1)
Write-Host "Paquete: $out ($size MB)"

# El panel rechaza lo que no sea x64 con Windows 10 1809+; el manifest lo fija,
# así que basta con comprobar que el paquete abre y lleva el ejecutable.
$check = Join-Path $env:TEMP ("msixcheck-" + [guid]::NewGuid().ToString("N"))
$makeappx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe" |
    Sort-Object FullName -Descending | Select-Object -First 1
if ($makeappx) {
    & $makeappx.FullName unpack /p $out /d $check /o | Out-Null
    $exe = Join-Path $check "stefani.exe"
    if (-not (Test-Path $exe)) { throw "El paquete no contiene stefani.exe." }
    $packed = Get-Content (Join-Path $check "AppxManifest.xml") -Raw
    $m = [regex]::Match($packed, 'Name="([^"]+)"\s+Publisher="([^"]+)"\s+Version="([^"]+)"')
    if (-not $m.Success) { throw "No se pudo leer la identidad del paquete." }
    Write-Host "Identity empaquetada: $($m.Value -replace '\s+', ' ')"
    Remove-Item $check -Recurse -Force
}

Write-Host ""
Write-Host "Siguiente: Partner Center > New submission > Packages > subir $out"
Write-Host "Si el panel pide .msixupload, sube el .msix: acepta ambos."
