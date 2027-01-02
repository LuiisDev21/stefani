param(
  [Parameter(Mandatory = $true)][ValidateSet("baseline", "after")][string]$Phase,
  [string]$Dataset = "library-copy",
  [string]$AppPath = "bin\\stefani.exe",
  [string]$OutFile = "",
  [string]$ScreenshotDir = "",
  [int]$DurationMs = 30000
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$evDir = Join-Path $repo "specs\\007-optimizacion-recursos-desktop-movil\\evidence"
New-Item -ItemType Directory -Force -Path $evDir | Out-Null
if (-not $OutFile) { $OutFile = Join-Path $evDir "$Phase-desktop.json" }

$profile = Join-Path $env:TEMP "stefani-perf-$Phase"
New-Item -ItemType Directory -Force -Path $profile | Out-Null
$realDb = Join-Path $env:APPDATA "stefani\\data\\stefani.db"
if ($Dataset -eq "library-copy" -and (Test-Path $realDb)) {
  $targetData = Join-Path $profile "data"
  New-Item -ItemType Directory -Force -Path $targetData | Out-Null
  Copy-Item $realDb (Join-Path $targetData "stefani.db") -Force
}

$app = Join-Path $repo $AppPath
if (-not (Test-Path $app)) { throw "No existe el binario de escritorio: $app (compilar con wails3 build)" }

function Save-WindowScreenshot($procId, [string]$Path) {
  Add-Type -AssemblyName System.Drawing
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Win32Shot {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
}
"@ -ErrorAction SilentlyContinue
  $p = Get-Process -Id $procId -ErrorAction Stop
  $h = $p.MainWindowHandle
  if ($h -eq [IntPtr]::Zero) { throw "La ventana principal no tiene handle" }
  [Win32Shot]::ShowWindow($h, 9) | Out-Null
  [Win32Shot]::SetWindowPos($h, [IntPtr]::Zero, 0, 0, 0, 0, 0x0003) | Out-Null
  try { $null = (New-Object -ComObject WScript.Shell).AppActivate($procId) } catch {}
  [Win32Shot]::BringWindowToTop($h) | Out-Null
  [Win32Shot]::SetForegroundWindow($h) | Out-Null
  Start-Sleep -Milliseconds 900
  $p.Refresh()
  if ($p.MainWindowHandle -ne $h) { $h = $p.MainWindowHandle }
  $rect = New-Object Win32Shot+RECT
  if (-not [Win32Shot]::GetWindowRect($h, [ref]$rect)) { throw "GetWindowRect falló" }
  $w = $rect.Right - $rect.Left
  $hgt = $rect.Bottom - $rect.Top
  if ($w -le 0 -or $hgt -le 0) { throw "Ventana sin tamaño visible" }
  $bmp = New-Object System.Drawing.Bitmap $w, $hgt
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($rect.Left, $rect.Top, 0, 0, $bmp.Size)
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

$oldHome = $env:STEFANI_HOME
$oldDebug = $env:STEFANI_DEBUG_WEBVIEW
$oldWv2 = $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
$env:STEFANI_HOME = $profile
$env:STEFANI_DEBUG_WEBVIEW = "1"
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9222"
$env:STEFANI_DISABLE_ONLINE = "1"
$env:STEFANI_DISABLE_AI = "1"
$env:STEFANI_DISABLE_UPDATES = "1"
$process = $null
$limitations = @()
try {
  $process = Start-Process -FilePath $app -PassThru
  $deadline = (Get-Date).AddSeconds(45)
  do {
    Start-Sleep -Milliseconds 700
    try { $process.Refresh() } catch {}
  } while ($process.MainWindowHandle -eq 0 -and -not $process.HasExited -and (Get-Date) -lt $deadline)
  if ($process.MainWindowHandle -eq 0) { $limitations += "La ventana principal no apareció en 45 s" }
  Start-Sleep -Seconds 3
  $ids = @($process.Id)
  try {
    $ids += @(Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $process.Id } | Select-Object -ExpandProperty ProcessId)
  } catch {}
  if ($ScreenshotDir) {
    New-Item -ItemType Directory -Force -Path $ScreenshotDir | Out-Null
    try { Save-WindowScreenshot $process.Id (Join-Path $ScreenshotDir "home.png") } catch { $limitations += "Captura de ventana falló: $($_.Exception.Message)" }
  }
  $cpuBefore = 0.0
  $ramBefore = 0L
  foreach ($id in $ids) {
    try { $p = Get-Process -Id $id -ErrorAction Stop; $cpuBefore += $p.CPU; $ramBefore += $p.WorkingSet64 } catch {}
  }
  $web = $null
  $cdpOk = $false
  try {
    $resp = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:9222/json" -TimeoutSec 3 -ErrorAction Stop
    if ($resp.StatusCode -eq 200 -and $resp.Content -match '"url":\s*"http') { $cdpOk = $true }
  } catch {}
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  if ($cdpOk) {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $webRaw = & bun --bun (Join-Path $repo "frontend\scripts\perf-scenarios.ts") --mode idle --duration-ms $DurationMs 2>$null | Select-Object -Last 1
    $ErrorActionPreference = $prevEap
    if ($LASTEXITCODE -eq 0 -and $webRaw) { try { $web = $webRaw | ConvertFrom-Json } catch {} }
    if (-not $web) { $limitations += "CDP disponible pero el sondeo web no devolvió métricas" }
    if ($sw.ElapsedMilliseconds -lt $DurationMs) { Start-Sleep -Milliseconds ($DurationMs - [int]$sw.ElapsedMilliseconds) }
  } else {
    $limitations += "CDP no disponible con una página http en 127.0.0.1:9222: frameP95Ms/jsHeapBytes/domNodes no medidos; CPU/RAM medidas por proceso"
    Start-Sleep -Milliseconds $DurationMs
  }
  $sw.Stop()
  $elapsedSec = [math]::Max(0.1, $sw.ElapsedMilliseconds / 1000.0)
  $cpuAfter = 0.0
  $ramAfter = 0L
  foreach ($id in $ids) {
    try { $p = Get-Process -Id $id -ErrorAction Stop; $cpuAfter += $p.CPU; $ramAfter += $p.WorkingSet64 } catch {}
  }
  $gpuValues = @()
  try {
    $gpu = Get-Counter '\GPU Engine(*)\Utilization Percentage' -MaxSamples 1 -ErrorAction Stop
    $gpuValues = @($gpu.CounterSamples | Where-Object { $_.CookedValue -gt 0 } | Select-Object -ExpandProperty CookedValue)
  } catch {}
  $cpuPercent = if ($elapsedSec -gt 0) { [math]::Round((($cpuAfter - $cpuBefore) / $elapsedSec / [Environment]::ProcessorCount) * 100, 2) } else { 0 }
  if ($cpuPercent -lt 0) { $cpuPercent = 0 }
  $gpuPercent = if ($gpuValues.Count -gt 0) { [math]::Round(($gpuValues | Measure-Object -Average).Average, 2) } else { $null }
  if ($null -eq $gpuPercent) { $limitations += "Contador de GPU no disponible en este entorno" }
  $report = [ordered]@{
    feature = "007-optimizacion-recursos-desktop-movil"
    phase = $Phase
    capturedAt = (Get-Date).ToString("o")
    version = "dev"
    environment = "$env:COMPUTERNAME / $([Environment]::OSVersion.VersionString)"
    scenarios = @([ordered]@{
      id = "desktop-idle-visible"
      platform = "desktop"
      state = "idle"
      dataset = $Dataset
      durationMs = $DurationMs
      actions = @()
      metrics = @("cpuPercent", "gpuPercent", "ramWorkingSetBytes", "frameP95Ms")
      environment = "$env:COMPUTERNAME / $([Environment]::OSVersion.VersionString)"
    })
    samples = @([ordered]@{
      scenarioId = "desktop-idle-visible"
      phase = $Phase
      cpuPercent = $cpuPercent
      gpuPercent = $gpuPercent
      ramWorkingSetBytes = $ramAfter
      ramPrivateBytes = $null
      frameP95Ms = if ($web) { $web.frameP95Ms } else { $null }
      frameSamples = if ($web) { $web.frames } else { 0 }
      jsHeapBytes = if ($web) { $web.jsHeapBytes } else { $null }
      domNodes = if ($web) { $web.domNodes } else { $null }
      samples = @($ids).Count
      notes = "CPU/RAM sobre el árbol de procesos de la app; ventana capturada: $([bool]$ScreenshotDir)"
    })
    limitations = $limitations
    notes = "Medición local de escritorio; informe generado por scripts/perf/measure-windows.ps1"
  }
  $report | ConvertTo-Json -Depth 8 | Set-Content -Path $OutFile -Encoding UTF8
  Write-Host "Informe guardado en $OutFile"
} finally {
  if ($process -and -not $process.HasExited) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue }
  $env:STEFANI_HOME = $oldHome
  $env:STEFANI_DEBUG_WEBVIEW = $oldDebug
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $oldWv2
}
