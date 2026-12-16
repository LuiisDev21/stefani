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
    [string]$Version = $env:VERSION,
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
$Version = "$Version".Trim()
if (-not $Version) {
    throw "Falta la versión del release: pasa -Version vX.Y.Z o define VERSION en el entorno."
}
$semver = $Version -replace "^v", ""
if ($semver -notmatch "^\d+\.\d+\.\d+$") {
    throw "Version debe ser la del release (vX.Y.Z), por ejemplo v1.0.61."
}
$packageVersion = "$semver.0"

$manifest = Get-Content "build\windows\msix\app_manifest.template.xml" -Raw
$manifest = $manifest.Replace("@IDENTITY_NAME@", $config.identityName)
$manifest = $manifest.Replace("@PUBLISHER@", $config.publisher)
$manifest = $manifest.Replace("@VERSION@", $packageVersion)
$manifest = $manifest.Replace("@DISPLAY_NAME@", $config.displayName)
$manifest = $manifest.Replace("@PUBLISHER_DISPLAY_NAME@", $config.publisherDisplayName)
$manifest = $manifest.Replace("@DESCRIPTION@", $config.description)
Set-Content "build\windows\msix\AppxManifest.xml" -Value $manifest -Encoding UTF8
Write-Host "Manifest para $($config.identityName) $packageVersion"

# El número del release es la única fuente: cmd/stampversion lo escribe en
# config.yml (Info), info.json (VersionInfo del .exe), Info.plist y NSIS. Así el
# ejecutable, el instalador y el paquete no pueden anunciar números distintos.
Write-Host "Versión $Version (MSIX $packageVersion)"
& go run ./cmd/stampversion -version $Version
if ($LASTEXITCODE -ne 0) { throw "stampversion falló." }

if (-not $SkipBuild) {
    Write-Host "Compilando $Version"
    $env:VERSION = $Version
    wails3 build
    if ($LASTEXITCODE -ne 0) { throw "wails3 build falló." }
}

$out = "bin\STEFANI-$packageVersion-$Arch.msix"

# El paquete no puede pedirle nada a la máquina: yt-dlp viaja dentro, junto al
# ejecutable. El zip y el instalador ya lo hacían; esto cierra el hueco que dejaba
# a la app de la Store sin reproducción online en un equipo limpio.
$ytdlp = Join-Path $root "bin\yt-dlp.exe"
if (-not (Test-Path $ytdlp)) {
    Write-Host "Descargando yt-dlp para el paquete"
    Push-Location $root
    go run ./cmd/fetchytdlp bin
    Pop-Location
    if (-not (Test-Path $ytdlp)) { throw "No se pudo obtener bin\yt-dlp.exe." }
}

$makeappx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe" |
    Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makeappx) { throw "No se encontró makeappx.exe (Windows SDK)." }

$staged = "bin\STEFANI-$packageVersion-$Arch.staged.msix"
$args = @(
    "tool", "msix",
    "--config", "build/config.yml",
    "--name", "stefani.exe",
    "--executable", "bin\stefani.exe",
    "--arch", $Arch,
    "--out", $staged,
    "--icon", "build\appicon.png",
    "--manifest", "build\windows\msix\AppxManifest.xml",
    "--publisher", $config.publisher
)
wails3 @args
if ($LASTEXITCODE -ne 0) { throw "El empaquetado MSIX falló." }
if (-not (Test-Path $staged)) { throw "No se generó $staged." }

# El tool empaqueta solo el ejecutable y los assets, así que se abre, se añade
# yt-dlp y se vuelve a cerrar con el mismo manifest.
$stage = "bin\msix-stage"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
& $makeappx.FullName unpack /p $staged /d $stage /o | Out-Null
if ($LASTEXITCODE -ne 0) { throw "makeappx unpack falló." }
Copy-Item $ytdlp (Join-Path $stage "yt-dlp.exe") -Force
& $makeappx.FullName pack /d $stage /p $out /o | Out-Null
if ($LASTEXITCODE -ne 0) { throw "makeappx pack falló." }
Remove-Item -Recurse -Force $stage
Remove-Item -Force $staged
if (-not (Test-Path $out)) { throw "No se generó $out." }

# Se firma aquí y no con --cert: el tool falla con SignerSign 0x8007000B,
# mientras que signtool directo funciona con el mismo .pfx. El sello de tiempo
# mantiene la firma válida cuando el certificado caduque.
if (Test-Path $CertPath) {
    $signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" |
        Sort-Object FullName -Descending | Select-Object -First 1
    if (-not $signtool) { throw "No se encontró signtool.exe (Windows SDK)." }

    # Se firma con el certificado del almacén (/n), no con el .pfx: signtool con
    # /f + /p falla aquí con SignerSign 0x8007000B, mientras que el mismo
    # certificado tomado del almacén firma sin problema. Se deja /f como respaldo
    # por si el certificado no está instalado.
    $absOut = Join-Path $root $out
    $absCert = Join-Path $root $CertPath
    $signOut = Join-Path $env:TEMP "stefani-sign-out.txt"
    $signErr = Join-Path $env:TEMP "stefani-sign-err.txt"
    $subject = $config.publisher -replace "^CN=", ""

    $signed = $false
    $lastSignError = ""
    for ($attempt = 1; $attempt -le 3 -and -not $signed; $attempt++) {
        Start-Sleep -Milliseconds (500 * $attempt)
        foreach ($withStamp in @($true, $false)) {
            $stamp = if ($withStamp) { " /tr http://timestamp.digicert.com /td SHA256" } else { "" }
            $variants = @(
                "sign /fd SHA256 /n `"$subject`"$stamp `"$absOut`"",
                "sign /fd SHA256 /f `"$absCert`" /p `"$CertPassword`"$stamp `"$absOut`""
            )
            foreach ($signArgs in $variants) {
                $proc = Start-Process -FilePath $signtool.FullName -ArgumentList $signArgs `
                    -Wait -PassThru -NoNewWindow -RedirectStandardOutput $signOut -RedirectStandardError $signErr
                if ($proc.ExitCode -eq 0) { $signed = $true; break }
                $lastSignError = (Get-Content $signErr -Raw -ErrorAction SilentlyContinue)
            }
            if ($signed) { break }
        }
    }
    if (-not $signed) { throw "No se pudo firmar el paquete: $lastSignError Si el certificado no está en el almacén, instálalo con: Import-PfxCertificate -FilePath $CertPath -CertStoreLocation Cert:\CurrentUser\My -Password (ConvertTo-SecureString '$CertPassword' -Force -AsPlainText)" }
    Write-Host "Firmado con el certificado de $subject"
}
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
    $exeVersion = (Get-Item $exe).VersionInfo
    if ($exeVersion.FileVersion -ne $packageVersion) {
        throw "stefani.exe dentro del MSIX anuncia $($exeVersion.FileVersion), no $packageVersion."
    }
    $packed = Get-Content (Join-Path $check "AppxManifest.xml") -Raw
    $m = [regex]::Match($packed, 'Name="([^"]+)"\s+Publisher="([^"]+)"\s+Version="([^"]+)"')
    if (-not $m.Success) { throw "No se pudo leer la identidad del paquete." }
    if ($m.Groups[3].Value -ne $packageVersion) {
        throw "El manifest empaquetado anuncia $($m.Groups[3].Value), no $packageVersion."
    }
    Write-Host "Identity empaquetada: $($m.Value -replace '\s+', ' ')"
    Remove-Item $check -Recurse -Force
}

Write-Host ""
Write-Host "Siguiente: Partner Center > New submission > Packages > subir $out"
Write-Host "Si el panel pide .msixupload, sube el .msix: acepta ambos."
