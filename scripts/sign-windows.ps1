param(
    [Parameter(Mandatory = $true)][string]$Path,
    [string]$CertPath = "build/windows/msix/store.pfx",
    [string]$CertPassword = $env:PFX_PASSWORD,
    [string]$Timestamp = "http://timestamp.digicert.com"
)

# Signs a Windows binary with the Store's certificate. The subject comes from
# store.json so the installer and the package always share one identity.
#
# signtool's own errors are native stderr, which ErrorActionPreference=Stop
# turns into a silent terminating error, so the output is captured to files and
# read back on failure.

$ErrorActionPreference = "Stop"

if (-not (Test-Path $Path)) { throw "No existe $Path." }
if (-not (Test-Path $CertPath)) { throw "No existe $CertPath." }

$config = Get-Content (Join-Path $PSScriptRoot "..\build\windows\msix\store.json") -Raw | ConvertFrom-Json
$subject = $config.publisher -replace '^CN=', ''

# Idempotent on purpose: the second call finds the certificate already loaded.
Import-PfxCertificate -FilePath $CertPath -CertStoreLocation Cert:\CurrentUser\My `
    -Password (ConvertTo-SecureString $CertPassword -Force -AsPlainText) -ErrorAction SilentlyContinue | Out-Null

$signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
if (-not $signtool) { throw "signtool.exe no está instalado (Windows SDK)." }

$out = Join-Path $env:TEMP "stefani-sign-out.txt"
$err = Join-Path $env:TEMP "stefani-sign-err.txt"

for ($try = 1; $try -le 3; $try++) {
    $signArgs = @("sign", "/fd", "SHA256", "/n", $subject, "/tr", $Timestamp, "/td", "SHA256", $Path)
    $process = Start-Process -FilePath $signtool.FullName -ArgumentList $signArgs -NoNewWindow -PassThru -Wait `
        -RedirectStandardOutput $out -RedirectStandardError $err
    if ($process.ExitCode -eq 0) {
        Write-Host "Firmado: $Path"
        exit 0
    }
    Start-Sleep -Milliseconds (500 * $try)
}

Get-Content $out -ErrorAction SilentlyContinue | Write-Host
Get-Content $err -ErrorAction SilentlyContinue | Write-Host
throw "No se pudo firmar $Path."
