param(
    [ValidateSet('api', 'mock')]
    [string]$Mode = 'api',
    [switch]$NoBrowser,
    [switch]$ShowWindows
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
[System.Net.WebRequest]::DefaultWebProxy = $null

$RootDir = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RootDir 'backend'
$FrontendDir = Join-Path $RootDir 'frontend'
$BackendPython = Join-Path $BackendDir '.venv\Scripts\python.exe'
$BackendDb = Join-Path $BackendDir 'data\dev.db'
$FrontendModules = Join-Path $FrontendDir 'node_modules'
$PidFile = Join-Path $env:TEMP 'kardy-space-dev-pids.json'

$BackendPort = 8000
$FrontendPort = 5173
$BackendHealthUrl = "http://127.0.0.1:$BackendPort/api/public/health"
$FrontendUrl = "http://localhost:$FrontendPort"

function Find-NodeDir {
    $cmd = Get-Command 'node.exe' -ErrorAction SilentlyContinue
    if ($cmd) {
        $dir = Split-Path -Parent $cmd.Source
        if (Test-Path (Join-Path $dir 'npm.cmd')) {
            return $dir
        }
    }

    $candidates = @(
        'D:\Program Files\Nodejs',
        'C:\Program Files\nodejs',
        'D:\nodejs',
        'C:\nodejs',
        (Join-Path $env:ProgramFiles 'nodejs'),
        (Join-Path $env:LOCALAPPDATA 'Programs\nodejs'),
        (Join-Path $env:APPDATA 'nvm\current')
    ) | Where-Object { $_ } | Select-Object -Unique

    foreach ($dir in $candidates) {
        if ((Test-Path (Join-Path $dir 'node.exe')) -and (Test-Path (Join-Path $dir 'npm.cmd'))) {
            return $dir
        }
    }
    return $null
}

function Test-PortOpen {
    param([int]$Port)
    $listening = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($listening) {
        return $true
    }
    foreach ($addr in @('127.0.0.1', '::1')) {
        $client = $null
        try {
            $ip = [System.Net.IPAddress]::Parse($addr)
            $client = New-Object System.Net.Sockets.TcpClient($ip.AddressFamily)
            $iar = $client.BeginConnect($ip, $Port, $null, $null)
            if ($iar.AsyncWaitHandle.WaitOne(250, $false)) {
                $client.EndConnect($iar)
                return $true
            }
        } catch {
            # Ignore connection refused / IPv6 unavailable
        } finally {
            if ($client) { $client.Dispose() }
        }
    }
    return $false
}

function Wait-HttpReady {
    param(
        [string]$Url,
        [int]$TimeoutSec = 20,
        [System.Diagnostics.Process]$Process = $null
    )
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        if ($Process -and $Process.HasExited) {
            return $false
        }
        try {
            $req = [System.Net.HttpWebRequest]::Create($Url)
            $req.Proxy = $null
            $req.Timeout = 1500
            $req.Method = 'GET'
            $res = $req.GetResponse()
            $code = [int]$res.StatusCode
            $res.Close()
            if ($code -ge 200 -and $code -lt 500) {
                return $true
            }
        } catch {
            # Not ready yet
        }
        Start-Sleep -Milliseconds 300
    }
    return $false
}

Write-Host ''
Write-Host '==================================================' -ForegroundColor Cyan
Write-Host '  Kardy Space 本地全栈一键启动' -ForegroundColor Cyan
Write-Host '==================================================' -ForegroundColor Cyan

# 1. 环境检查
Write-Host '[1/4] 检查运行环境...' -ForegroundColor White

$NodeDir = Find-NodeDir
if (-not $NodeDir) {
    Write-Host '  [错误] 未找到 Node.js (node.exe / npm.cmd)。请确认已安装 Node.js 或将其加入 PATH。' -ForegroundColor Red
    exit 1
}

if ($Mode -eq 'api' -and -not (Test-Path $BackendPython)) {
    Write-Host "  [错误] 未找到后端虚拟环境: $BackendPython" -ForegroundColor Red
    Write-Host '  请先在 backend 目录执行: python -m venv .venv && .\.venv\Scripts\python.exe -m pip install -r requirements.txt' -ForegroundColor Yellow
    exit 1
}

if (-not (Test-Path $FrontendModules)) {
    Write-Host "  [错误] 未找到前端依赖目录: $FrontendModules" -ForegroundColor Red
    Write-Host '  请先在 frontend 目录执行: npm install' -ForegroundColor Yellow
    exit 1
}

if ($Mode -eq 'api' -and -not (Test-Path $BackendDb)) {
    Write-Host '  [提示] 尚未检测到 backend\data\dev.db，如首次使用请先初始化站主账号：' -ForegroundColor Yellow
    Write-Host '         cd backend && .\.venv\Scripts\python.exe -m app.scripts.seed --owner-only' -ForegroundColor Yellow
}

Write-Host "  Node.js : $NodeDir" -ForegroundColor DarkGray
if ($Mode -eq 'api') {
    Write-Host "  Python  : $BackendPython" -ForegroundColor DarkGray
}

$winStyle = if ($ShowWindows) { 'Normal' } else { 'Minimized' }
$pidState = @{
    startedAt   = (Get-Date).ToString('o')
    backendPid  = $null
    frontendPid = $null
}
if (Test-Path $PidFile) {
    try {
        $prev = Get-Content $PidFile -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($prev.backendPid) { $pidState.backendPid = [int]$prev.backendPid }
        if ($prev.frontendPid) { $pidState.frontendPid = [int]$prev.frontendPid }
    } catch {}
}

# 2. 启动后端 FastAPI
if ($Mode -eq 'api') {
    Write-Host "[2/4] 启动后端 FastAPI (http://127.0.0.1:$BackendPort)..." -ForegroundColor White
    if (Test-PortOpen -Port $BackendPort) {
        Write-Host "  [跳过] 端口 $BackendPort 已在运行，直接复用现有后端服务。" -ForegroundColor Yellow
    } else {
        $backendArgs = "/k title Kardy Space - Backend ($BackendPort) & .venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port $BackendPort"
        $backendProc = Start-Process -FilePath 'cmd.exe' `
            -WorkingDirectory $BackendDir `
            -WindowStyle $winStyle `
            -PassThru `
            -ArgumentList $backendArgs
        $pidState.backendPid = $backendProc.Id

        if (Wait-HttpReady -Url $BackendHealthUrl -TimeoutSec 20 -Process $backendProc) {
            Write-Host '  [OK] 后端健康检查通过 (/api/public/health)' -ForegroundColor Green
        } else {
            Write-Host '  [错误] 后端启动超时或异常退出，请点击任务栏的 "Kardy Space - Backend (8000)" 窗口查看日志。' -ForegroundColor Red
            exit 1
        }
    }
} else {
    Write-Host '[2/4] Mock 演示模式：跳过后端启动。' -ForegroundColor DarkGray
}

# 3. 启动前端 Vite（通过进程环境原生继承 Node PATH 与 VITE_API_MODE，避免路径转义问题）
Write-Host "[3/4] 启动前端 Vite ($FrontendUrl | MODE=$Mode)..." -ForegroundColor White
if (Test-PortOpen -Port $FrontendPort) {
    Write-Host "  [跳过] 端口 $FrontendPort 已在运行，直接复用现有前端服务。" -ForegroundColor Yellow
} else {
    $env:Path = "$NodeDir;$env:Path"
    $env:VITE_API_MODE = $Mode
    $frontendArgs = "/k title Kardy Space - Frontend ($FrontendPort) & npm.cmd run dev -- --port $FrontendPort --strictPort"
    $frontendProc = Start-Process -FilePath 'cmd.exe' `
        -WorkingDirectory $FrontendDir `
        -WindowStyle $winStyle `
        -PassThru `
        -ArgumentList $frontendArgs
    $pidState.frontendPid = $frontendProc.Id

    if (Wait-HttpReady -Url $FrontendUrl -TimeoutSec 20 -Process $frontendProc) {
        Write-Host '  [OK] 前端开发服务已就绪' -ForegroundColor Green
    } else {
        Write-Host '  [错误] 前端启动超时或异常退出，请点击任务栏的 "Kardy Space - Frontend (5173)" 窗口查看日志。' -ForegroundColor Red
        exit 1
    }
}

# 保存运行中的窗口 PID 到系统临时目录（不污染 Git 工作区）
try {
    $pidState | ConvertTo-Json | Set-Content -Path $PidFile -Encoding UTF8
} catch {}

# 4. 自动打开浏览器
if (-not $NoBrowser) {
    Write-Host "[4/4] 自动打开浏览器: $FrontendUrl" -ForegroundColor White
    Start-Process $FrontendUrl
} else {
    Write-Host '[4/4] 已指定 -NoBrowser，跳过自动打开浏览器。' -ForegroundColor DarkGray
}

Write-Host ''
Write-Host '全部启动完成！' -ForegroundColor Green
Write-Host "  前端主页 : $FrontendUrl" -ForegroundColor White
if ($Mode -eq 'api') {
    Write-Host "  后端文档 : http://127.0.0.1:$BackendPort/docs" -ForegroundColor White
}
Write-Host '  服务日志 : 已最小化到任务栏，随时可点开查看' -ForegroundColor DarkGray
Write-Host '  一键停止 : 双击项目根目录 stop-dev.bat' -ForegroundColor DarkGray
Write-Host ''

if (-not $NoBrowser) {
    Write-Host '本引导窗口将在 3 秒后自动关闭...' -ForegroundColor DarkGray
    Start-Sleep -Seconds 3
}
