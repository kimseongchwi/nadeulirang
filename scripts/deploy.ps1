<#
공개 서버(AWS Lightsail 서울, Ubuntu 24.04, 2GB)를 PC에서 다룬다. 서버에서 도는 파일은 deploy/ 에 있다.

  .\scripts\deploy.ps1 setup                     새 서버 준비(처음 한 번. deploy/의 설정을 고쳤을 때도 다시)
  .\scripts\deploy.ps1 setup -Domain example.com 도메인과 HTTPS 켜기(도메인이 서버를 가리킨 뒤)
  .\scripts\deploy.ps1 env                       서버의 인증키와 문의 주소를 편집기로 적기
  .\scripts\deploy.ps1 app                       커밋된 코드를 올려 빌드하고 바꾸기
  .\scripts\deploy.ps1 data                      이 PC의 DB를 서버로 옮기기(-Replace: 서버 데이터를 백업해 두고 바꾸기)
  .\scripts\deploy.ps1 collect-on / collect-off  날마다 수집 켜기 / 끄기
  .\scripts\deploy.ps1 backup                    지금 백업해서 이 PC의 .local/backups/ 로 받기
  .\scripts\deploy.ps1 status                    서비스·예약·메모리·디스크와 마지막 수집 기록 보기

처음 여는 순서
  1. Lightsail 서울에 Ubuntu 24.04(OS 전용), 2GB 인스턴스를 만들고 고정 IP를 붙인다.
  2. 네트워킹에서 HTTPS(TCP 443)를 연다. 22와 80은 처음부터 열려 있다(AWS 안내, 2026-12-22 확인).
     22는 '내 IP'로 좁혀 둔다.
  3. SSH 키를 받아 저장소 밖에 두고, 저장소 루트 .env에 DEPLOY_HOST와 DEPLOY_KEY를 적는다.
  4. setup → env → app → data → collect-on 순서로 돌린다.
  5. 도메인의 A 레코드를 고정 IP로 맞춘 뒤 setup -Domain 으로 HTTPS를 켠다.

주의: 원천 호출 한도는 인증키 하나로 함께 쓴다. 서버 수집을 켠 뒤에는 이 PC에서 collect.ps1을 돌리지 않는다.
#>
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('setup', 'env', 'app', 'data', 'collect-on', 'collect-off', 'backup', 'status')]
    [string]$Command,
    [ValidatePattern('^$|^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$')]
    [string]$Domain = '',
    [switch]$Replace
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$work = Join-Path $root '.local\deploy'
New-Item -ItemType Directory -Force $work | Out-Null

function Get-Setting([string]$name) {
    $file = Join-Path $root '.env'
    if (-not (Test-Path $file)) { return '' }
    $line = Get-Content $file -Encoding UTF8 | Where-Object { $_ -match "^\s*$name\s*=" } | Select-Object -Last 1
    if ($line) { return ($line -split '=', 2)[1].Trim() }
    return ''
}

$server = Get-Setting 'DEPLOY_HOST'
$key = Get-Setting 'DEPLOY_KEY'
if (-not $server) { throw '.env에 DEPLOY_HOST가 없다. 예: DEPLOY_HOST=ubuntu@서버주소' }
$options = @('-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30')
if ($key) {
    if (-not (Test-Path $key)) { throw 'DEPLOY_KEY 파일이 없다' }
    $options += @('-i', $key)
}

function Invoke-Server([string]$line) {
    & ssh @options $server $line
    if ($LASTEXITCODE -ne 0) { throw "서버 명령 실패(코드 $LASTEXITCODE)" }
}
function Send-File([string]$local, [string]$remote) {
    & scp @options $local "${server}:$remote"
    if ($LASTEXITCODE -ne 0) { throw '파일을 올리지 못했다' }
}
# 커밋된 것만 묶는다. Windows의 줄바꿈(CRLF)이 섞이지 않게 autocrlf를 끈다.
function New-SourceArchive {
    if (& git -C $root status --porcelain) { Write-Warning '커밋하지 않은 변경은 올라가지 않는다.' }
    $file = Join-Path $work 'nadeulirang-src.tar'
    & git -C $root -c core.autocrlf=false archive --format=tar -o $file HEAD deploy server web
    if ($LASTEXITCODE -ne 0) { throw '소스를 묶지 못했다' }
    return $file
}

switch ($Command) {
    'setup' {
        Send-File (New-SourceArchive) 'nadeulirang-src.tar'
        Invoke-Server "mkdir -p nadeulirang-setup && tar -xf nadeulirang-src.tar -C nadeulirang-setup deploy && sudo bash nadeulirang-setup/deploy/setup.sh $Domain"
    }
    'env' {
        # 키는 명령줄이나 이 PC의 화면 기록에 남기지 않고 서버의 편집기에 바로 적는다.
        & ssh -t @options $server 'sudo nano /etc/nadeulirang/server.env && sudo nano /etc/nadeulirang/web.env'
        Write-Host '문의 주소를 바꿨으면 app을 다시 돌려야 화면에 나타난다.'
    }
    'app' {
        $commit = (& git -C $root rev-parse --short HEAD).Trim()
        Send-File (New-SourceArchive) 'nadeulirang-src.tar'
        Invoke-Server "mkdir -p nadeulirang-setup && tar -xf nadeulirang-src.tar -C nadeulirang-setup deploy && sudo bash nadeulirang-setup/deploy/release.sh nadeulirang-src.tar $commit"
    }
    'data' {
        $dump = Join-Path $work 'local.dump'
        & (Join-Path $root '.local\pgsql\bin\pg_dump.exe') -h 127.0.0.1 -p 5432 -U postgres -w -Fc -f $dump nadeulirang
        if ($LASTEXITCODE -ne 0) { throw '로컬 DB를 받지 못했다. scripts\db.ps1 start 로 켰는지 본다' }
        Send-File $dump 'local.dump'
        $flag = if ($Replace) { '--replace' } else { '' }
        Invoke-Server "sudo bash /opt/nadeulirang/restore.sh local.dump $flag"
    }
    'collect-on' {
        Invoke-Server "sudo grep -q '^DATA_GO_KR_SERVICE_KEY=.' /etc/nadeulirang/server.env || { echo '인증키가 비어 있다. env로 먼저 적는다'; exit 1; }; sudo systemctl enable --now nadeulirang-collect.timer && systemctl list-timers nadeulirang-collect.timer --no-pager"
    }
    'collect-off' {
        Invoke-Server 'sudo systemctl disable --now nadeulirang-collect.timer'
    }
    'backup' {
        $folder = Join-Path $root '.local\backups'
        New-Item -ItemType Directory -Force $folder | Out-Null
        $file = Join-Path $folder ("server-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
        # Windows PowerShell 5.1은 명령 안의 큰따옴표를 지워 보내므로 쓰지 않는다.
        Invoke-Server 'sudo systemctl start nadeulirang-backup && sudo find /var/backups/nadeulirang -name \*.dump | sort | tail -n 1 | xargs sudo cat > nadeulirang-backup.dump'
        & scp @options "${server}:nadeulirang-backup.dump" $file
        if ($LASTEXITCODE -ne 0) { throw '백업을 받지 못했다' }
        Write-Host "받음: $file"
    }
    'status' {
        Invoke-Server "systemctl --no-pager --plain list-units 'nadeulirang-*' caddy.service postgresql@18-main.service --all; systemctl list-timers 'nadeulirang-*' --no-pager; free -h; df -h /; sudo journalctl -u nadeulirang-collect --no-pager -n 200 | grep -E '끝:|실패' | tail -n 12"
    }
}
