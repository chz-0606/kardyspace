$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$RootDir = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $env:TEMP 'kardy-space-dev-pids.json'
$TargetPorts = @(8000, 5173)
$StoppedAny = $false

function Test-BelongsToKardySpace {
    param([int]$TargetPid)
    try {
        $cim = Get-CimInstance Win32_Process -Filter "ProcessId = $TargetPid" -ErrorAction SilentlyContinue
        if (-not $cim) { return $false }
        $cmdLine = [string]$cim.CommandLine
        $exePath = [string]$cim.ExecutablePath
        $haystack = "$cmdLine $exePath"
        if ($haystack.IndexOf($RootDir, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
            return $true
        }
        if ($cmdLine -match 'Kardy Space - (Backend|Frontend)' -or $cmdLine -match 'uvicorn\s+app\.main:app') {
            return $true
        }
        return $false
    } catch {
        return $false
    }
}

function Stop-ProcessTreeSafe {
    param(
        [int]$TargetPid,
        [string]$Label,
        [string[]]$AllowedNames = @('powershell', 'pwsh', 'python', 'python3', 'node', 'cmd')
    )
    if ($TargetPid -le 0) { return $false }
    $proc = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue
    if (-not $proc) { return $false }
    if ($AllowedNames -notcontains $proc.ProcessName.ToLowerInvariant()) {
        return $false
    }
    if (-not (Test-BelongsToKardySpace -TargetPid $TargetPid)) {
        Write-Host "  [跳过] $Label (PID: $TargetPid, $($proc.ProcessName)) 不属于本项目，已保留以免误杀。" -ForegroundColor Yellow
        return $false
    }
    & taskkill.exe /PID $TargetPid /T /F 2>$null | Out-Null
    Write-Host "  [已停止] $Label (PID: $TargetPid, $($proc.ProcessName))" -ForegroundColor Green
    return $true
}

Write-Host ''
Write-Host '==================================================' -ForegroundColor Cyan
Write-Host '  Kardy Space 本地全栈一键停止' -ForegroundColor Cyan
Write-Host '==================================================' -ForegroundColor Cyan

# 1. 先按记录的启动窗口 PID 核对归属后停止
if (Test-Path $PidFile) {
    try {
        $saved = Get-Content $PidFile -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($saved.backendPid) {
            if (Stop-ProcessTreeSafe -TargetPid ([int]$saved.backendPid) -Label '后端窗口与服务') {
                $StoppedAny = $true
            }
        }
        if ($saved.frontendPid) {
            if (Stop-ProcessTreeSafe -TargetPid ([int]$saved.frontendPid) -Label '前端窗口与服务') {
                $StoppedAny = $true
            }
        }
    } catch {}
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
}

# 2. 兜底扫描 8000 / 5173 端口，但严格核对命令行归属本项目才终止
foreach ($port in $TargetPorts) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($conns) {
        $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($p in $pids) {
            $role = if ($port -eq 8000) { "后端端口 $port" } else { "前端端口 $port" }
            if (Stop-ProcessTreeSafe -TargetPid ([int]$p) -Label $role -AllowedNames @('python', 'python3', 'node')) {
                $StoppedAny = $true
            }
        }
    }
}

if (-not $StoppedAny) {
    Write-Host '  当前没有运行中的 Kardy Space 前后端服务。' -ForegroundColor Yellow
} else {
    Write-Host ''
    Write-Host '全部本地服务已干净停止。' -ForegroundColor Green
}

Write-Host ''
Start-Sleep -Seconds 2
