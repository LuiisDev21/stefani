param(
  [Parameter(Mandatory = $true)][ValidateSet("baseline", "after")][string]$Phase,
  [string]$Dataset = "library-copy",
  [string]$OutFile = "",
  [int]$DurationSec = 30,
  [string]$ScreenshotDir = ""
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$evDir = Join-Path $repo "specs\\007-optimizacion-recursos-desktop-movil\\evidence"
New-Item -ItemType Directory -Force -Path $evDir | Out-Null
if (-not $OutFile) { $OutFile = Join-Path $evDir "$Phase-mobile.json" }

$limitations = @()
$devices = @()
try {
  $devices = @(& adb devices 2>$null | ForEach-Object { ($_ -replace "`r", "").Trim() } | Where-Object { $_ -match '^\S+\s+device$' })
} catch { $limitations += "adb no disponible en este entorno" }
if ($devices.Count -eq 0) {
  $limitations += "Sin dispositivo TinyDroid/emulador conectado: no se pudieron medir CPU/RAM ni fotogramas móviles"
  $report = [ordered]@{
    feature = "007-optimizacion-recursos-desktop-movil"; phase = $Phase; capturedAt = (Get-Date).ToString("o"); version = "dev"; environment = "sin dispositivo ADB"
    scenarios = @(); samples = @(); limitations = $limitations; notes = "Ejecutar con TinyDroid o emulador conectado; el arnés no inventa métricas no observables."
  }
  $report | ConvertTo-Json -Depth 6 | Set-Content -Path $OutFile -Encoding UTF8
  Write-Host "Sin dispositivo ADB; limitación registrada en $OutFile"
  exit 0
}

$serial = (($devices[0] -split "\s+")[0])
$pkg = "app.stefani.mobile"
$activity = "app.stefani.mobile/com.wails.app.MainActivity"
$api = (& adb -s $serial shell getprop ro.build.version.sdk 2>$null) -join ""
$api = ($api -replace "\s", "")

& adb -s $serial shell am force-stop $pkg | Out-Null
& adb -s $serial shell am start -n $activity | Out-Null
Start-Sleep -Seconds 5
$pidRaw = (& adb -s $serial shell pidof $pkg 2>$null) -join ""
$pidValue = ($pidRaw -replace "\s", "")
if (-not $pidValue -or $pidValue -notmatch '^\d+$') {
  $limitations += "La app $pkg no arrancó o no dejó proceso observable"
  $report = [ordered]@{
    feature = "007-optimizacion-recursos-desktop-movil"; phase = $Phase; capturedAt = (Get-Date).ToString("o"); version = "dev"; environment = "ADB $serial"
    scenarios = @(); samples = @(); limitations = $limitations; notes = "Sin proceso de app; no se inventan métricas"
  }
  $report | ConvertTo-Json -Depth 6 | Set-Content -Path $OutFile -Encoding UTF8
  exit 0
}

$memRaw = & adb -s $serial shell dumpsys meminfo $pkg 2>$null
if ($ScreenshotDir) {
  New-Item -ItemType Directory -Force -Path $ScreenshotDir | Out-Null
  $shot = Join-Path $ScreenshotDir "home.png"
  try { cmd /c "adb -s $serial exec-out screencap -p > `"$shot`"" } catch { $limitations += "Captura móvil falló" }
}
$ramKb = 0
foreach ($line in @($memRaw)) {
  if ("$line" -match "^\s*TOTAL\s+(\d+)") { $ramKb = [int64]$Matches[1]; break }
}
if ($ramKb -le 0) { $limitations += "RAM móvil no observable" }

# TinyDroid exposes per-window CPU accounting in logcat ("tinydroid: ... idle X ms").
# /proc/<pid>/stat is synthetic on this runtime and dumpsys cpuinfo is absent, so
# use the idle-time accounting instead of an unreliable tick delta.
& adb -s $serial logcat -c | Out-Null
Start-Sleep -Seconds ($DurationSec + 1)
$logLines = @(& adb -s $serial logcat -d 2>$null | Where-Object { "$_" -match "tinydroid:.*idle\s+[0-9.]+" })
$samples = @()
foreach ($line in $logLines) {
  if ("$line" -match "tinydroid:\s+([0-9.]+)\s+frames per second.*?(?:;|,)\s+idle\s+([0-9.]+)") {
    $fps = [double]$Matches[1]
    $idleMs = [double]$Matches[2]
    # TinyDroid alterna ventanas de ~5 s y ~10 s; normaliza cada ventana a su
    # duración real en lugar de asumir siempre 10 s.
    if ($idleMs -ge 8000) { $windowMs = 10000.0 }
    elseif ($idleMs -ge 4500) { $windowMs = 5000.0 }
    else { continue }
    $activeMs = [math]::Max(0.0, $windowMs - $idleMs)
    $samples += [pscustomobject]@{ Fps = $fps; Cpu = ($activeMs / $windowMs) * 100.0; Idle = $idleMs; Window = $windowMs }
  }
}
$cpuPercent = 0.0
if ($samples.Count -gt 0) {
  $cpuPercent = [math]::Round(($samples | Measure-Object -Property Cpu -Average).Average, 2)
} else {
  $limitations += "TinyDroid no emitió líneas de contabilidad de CPU durante la ventana; CPU no observable"
}
$limitations += "CPU móvil derivada de logcat tinydroid (10000-idle)/10000; es un emulador, no un dispositivo físico"
$limitations += "TinyDroid bloquea input en apps release y mata/oculta el proceso al ir a Home: no se pudo medir segundo plano real"
$limitations += "TinyDroid/emulador no permite medir GPU ni audio real con pantalla apagada"
$state = "idle"
$envStr = "ADB $serial (Android API $api)"
$report = [ordered]@{
  feature = "007-optimizacion-recursos-desktop-movil"
  phase = $Phase
  capturedAt = (Get-Date).ToString("o")
  version = "dev"
  environment = $envStr
  scenarios = @([ordered]@{
    id = "mobile-idle-visible"
    platform = "mobile"
    state = $state
    dataset = $Dataset
    durationMs = $DurationSec * 1000
    actions = @("abrir app", "esperar en Inicio sin interacción")
    metrics = @("cpuPercent", "ramWorkingSetBytes")
    environment = $envStr
  })
  samples = @([ordered]@{
    scenarioId = "mobile-idle-visible"
    phase = $Phase
    cpuPercent = $cpuPercent
    gpuPercent = $null
    ramWorkingSetBytes = $ramKb * 1024
    ramPrivateBytes = $null
    frameP95Ms = $null
    frameSamples = 0
    jsHeapBytes = $null
    domNodes = $null
    samples = [math]::Max(1, $samples.Count)
    notes = "PSS TOTAL de dumpsys meminfo; CPU promedio de $($samples.Count) ventanas logcat tinydroid; ventana de $DurationSec s"
  })
  limitations = $limitations
  notes = "Medición móvil sobre TinyDroid/emulador; no sustituye un dispositivo físico"
}
$report | ConvertTo-Json -Depth 8 | Set-Content -Path $OutFile -Encoding UTF8
Write-Host "Informe guardado en $OutFile"
