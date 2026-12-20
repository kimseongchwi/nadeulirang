# 개발할 때 쓰는 세 가지(DB, Spring 서버, 웹)를 터미널 하나에서 한 번에 켠다.
#
#   .\scripts\dev.ps1
#
# 이미 켜져 있는 것은 건너뛴다(포트가 열려 있는지로 안다).
#   1. DB(5432)        꺼져 있으면 .\scripts\db.ps1 start
#   2. Spring(8080)    꺼져 있으면 이 창 안에서 켠다(새 창을 띄우지 않는다)
#   3. 웹(3000)        이 창에서 켠다
# 두 서버의 출력이 이 창에 섞여 나온다. Spring은 준비까지 20초쯤 걸린다.
# Ctrl+C를 누르면 웹과, 이 명령이 켠 Spring이 함께 꺼진다. DB는 .\scripts\db.ps1 stop 으로 끈다.

$root = Split-Path $PSScriptRoot -Parent

function Test-Port([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $client.Connect('127.0.0.1', $Port)
        return $true
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

if (Test-Port 5432) {
    Write-Host 'DB: 이미 켜져 있다'
} else {
    & (Join-Path $PSScriptRoot 'db.ps1') start
}

$spring = $null
try {
    if (Test-Port 8080) {
        Write-Host 'Spring 서버: 이미 켜져 있다'
    } else {
        Write-Host 'Spring 서버: 켠다(준비까지 20초쯤)'
        $spring = Start-Process (Join-Path $root 'server\mvnw.cmd') -ArgumentList 'spring-boot:run' `
            -WorkingDirectory (Join-Path $root 'server') -NoNewWindow -PassThru
    }

    if (Test-Port 3000) {
        Write-Host '웹: 이미 켜져 있다 → http://localhost:3000'
        # 웹이 이미 켜져 있으면 이 창은 Spring만 맡는다. Spring이 꺼질 때까지 기다린다.
        if ($spring) { $spring.WaitForExit() }
    } else {
        Write-Host '웹: 켠다 → http://localhost:3000 (Ctrl+C로 둘 다 끈다)'
        Push-Location (Join-Path $root 'web')
        try {
            npm run dev
        } finally {
            Pop-Location
        }
    }
} finally {
    # mvnw는 그 아래에 Java를 따로 띄우므로, 아래에 딸린 것까지 함께 끈다.
    if ($spring -and -not $spring.HasExited) {
        & taskkill /T /F /PID $spring.Id | Out-Null
    }
}
