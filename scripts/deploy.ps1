<#
공개 서버(NCP Micro, Ubuntu 24.04, 메모리 1GB·디스크 10GB)를 PC에서 다룬다. 서버에서 도는 파일은 deploy/ 에 있다.

  .\scripts\deploy.ps1 setup                     새 서버 준비(처음 한 번. deploy/의 설정을 고쳤을 때도 다시)
  .\scripts\deploy.ps1 setup -Domain example.com 도메인과 HTTPS 켜기(도메인이 서버를 가리킨 뒤)
  .\scripts\deploy.ps1 env                       서버의 공공데이터 인증키를 편집기로 적기
  .\scripts\deploy.ps1 env-copy                  이 PC의 .env에 있는 인증키와 카카오 키를 서버로 옮기기
  .\scripts\deploy.ps1 build                     커밋된 코드를 이 PC에서 빌드해 묶음만 만들기(올리지 않음)
  .\scripts\deploy.ps1 app                       이 PC에서 빌드해 올리고 바꾸기(-Ref 커밋: 다른 커밋으로)
  .\scripts\deploy.ps1 data                      이 PC의 DB를 서버로 옮기기(-Replace: 서버 데이터를 백업해 두고 바꾸기)
  .\scripts\deploy.ps1 data -File 백업.dump      받아 둔 백업을 서버에 넣기(다른 서버로 이사할 때)
  .\scripts\deploy.ps1 collect-on / collect-off  날마다 수집 켜기 / 끄기
  .\scripts\deploy.ps1 deploy-on / deploy-off    main에 푸시하면 서버가 받아 가는 자동 배포 켜기 / 끄기
  .\scripts\deploy.ps1 backup                    지금 백업해서 이 PC의 .local/backups/ 로 받기
  .\scripts\deploy.ps1 status                    서비스·예약·메모리·디스크와 마지막 수집 기록 보기

처음 여는 순서
  1. Ubuntu 24.04(x86_64) 서버를 만들고 공인 IP를 붙인다.
  2. 방화벽(NCP는 ACG)에서 80과 443은 모두에게, 22는 '내 IP'에만 연다.
  3. SSH 키를 저장소 밖에 두고 서버에 등록한 뒤, 저장소 루트 .env에 DEPLOY_HOST와 DEPLOY_KEY를 적는다.
  4. setup → env-copy → app → data → collect-on 순서로 돌린다.
  5. 도메인의 A 레코드를 공인 IP로 맞춘 뒤 setup -Domain 으로 HTTPS를 켠다.
     도메인을 사기 전에는 1-2-3-4.sslip.io(공인 IP를 -로 이은 무료 주소)로 시험할 수 있다.

다른 서버로 이사하는 순서(예: NCP → AWS)
  1. 옛 서버에서 collect-off, backup.
  2. .env의 DEPLOY_HOST와 DEPLOY_KEY를 새 서버로 바꾸고 setup → env → app.
  3. data -File 받은백업.dump → collect-on. 도메인의 A 레코드를 새 IP로 바꾸고 setup -Domain.

주의: 원천 호출 한도는 인증키 하나로 함께 쓴다. 서버 수집을 켠 뒤에는 이 PC에서 collect.ps1을 돌리지 않는다.
#>
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('setup', 'env', 'env-copy', 'build', 'app', 'data', 'collect-on', 'collect-off', 'deploy-on', 'deploy-off', 'backup', 'status')]
    [string]$Command,
    [ValidatePattern('^$|^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$')]
    [string]$Domain = '',
    [string]$File = '',
    [ValidatePattern('^[0-9A-Za-z._/-]+$')]
    [string]$Ref = 'HEAD',
    [switch]$Replace
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$work = Join-Path $root '.local\deploy'
New-Item -ItemType Directory -Force $work | Out-Null

function Get-Setting([string]$name, [string]$path = '.env') {
    $file = Join-Path $root $path
    if (-not (Test-Path $file)) { return '' }
    $line = Get-Content $file -Encoding UTF8 | Where-Object { $_ -match "^\s*$name\s*=" } | Select-Object -Last 1
    if ($line) { return ($line -split '=', 2)[1].Trim() }
    return ''
}

$server = Get-Setting 'DEPLOY_HOST'
$key = Get-Setting 'DEPLOY_KEY'
if (-not $server -and $Command -ne 'build') { throw '.env에 DEPLOY_HOST가 없다. 예: DEPLOY_HOST=root@서버주소' }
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
function New-SourceArchive([string[]]$paths) {
    if (& git -C $root status --porcelain) { Write-Warning '커밋하지 않은 변경은 올라가지 않는다.' }
    $file = Join-Path $work 'nadeulirang-src.tar'
    & git -C $root -c core.autocrlf=false archive --format=tar -o $file $Ref @paths
    if ($LASTEXITCODE -ne 0) { throw '소스를 묶지 못했다' }
    return $file
}
# 이 PC에서 빌드해 서버에서 바로 돌 묶음을 만든다. 메모리 1GB 서버에서는 빌드하다 멈출 수 있어서다.
# 작업 중인 폴더와 섞이지 않게 .local/deploy/build에 커밋된 코드만 풀어 빌드한다.
function New-Bundle([string]$id) {
    $build = Join-Path $work 'build'
    $bundle = Join-Path $work 'bundle'
    foreach ($folder in $build, $bundle) {
        if (Test-Path $folder) { Remove-Item -Recurse -Force $folder }
        New-Item -ItemType Directory $folder | Out-Null
    }
    $source = New-SourceArchive @('server', 'web')
    # Git Bash의 tar는 C: 를 다른 컴퓨터 이름으로 읽으므로 Windows의 tar를 쓴다.
    $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
    & $tar -xf $source -C $build
    if ($LASTEXITCODE -ne 0) { throw '소스를 풀지 못했다' }

    Write-Host '== Spring 빌드'
    Push-Location (Join-Path $build 'server')
    try {
        & .\mvnw.cmd -q -B -DskipTests package | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'Spring을 빌드하지 못했다' }
    } finally { Pop-Location }
    New-Item -ItemType Directory (Join-Path $bundle 'server') | Out-Null
    Copy-Item (Join-Path $build 'server\target\server-*.jar') (Join-Path $bundle 'server\app.jar')

    Write-Host '== 웹 빌드'
    $web = Join-Path $build 'web'
    # 비밀값이 아닌 것만 적는다. 이 파일은 묶음에 함께 들어가 서버에서도 읽힌다. 문의 주소는 이 PC의 web/.env에서 가져온다.
    $values = "API_BASE_URL=http://127.0.0.1:8080`nCONTACT_EMAIL=$(Get-Setting 'CONTACT_EMAIL' 'web\.env')`n"
    [IO.File]::WriteAllText((Join-Path $web '.env.production'), $values)
    Push-Location $web
    # 배포마다 버전 이름이 달라 열려 있던 화면이 스스로 새로 받는다(Next.js deploymentId).
    $env:NEXT_DEPLOYMENT_ID = $id; $env:NEXT_STANDALONE = '1'; $env:NEXT_TELEMETRY_DISABLED = '1'
    try {
        & npm.cmd ci --no-audit --no-fund | Out-Host
        if ($LASTEXITCODE -ne 0) { throw '웹 라이브러리를 받지 못했다' }
        & npm.cmd run build | Out-Host
        if ($LASTEXITCODE -ne 0) { throw '웹을 빌드하지 못했다' }
    } finally {
        Pop-Location
        Remove-Item Env:NEXT_DEPLOYMENT_ID, Env:NEXT_STANDALONE, Env:NEXT_TELEMETRY_DISABLED
    }
    # standalone에는 public과 정적 파일이 빠져 있어 따로 넣는다(Next.js 안내 'output').
    Copy-Item -Recurse (Join-Path $web '.next\standalone') (Join-Path $bundle 'web')
    Copy-Item -Recurse (Join-Path $web '.next\static') (Join-Path $bundle 'web\.next\static')
    Copy-Item -Recurse (Join-Path $web 'public') (Join-Path $bundle 'web\public')

    $file = Join-Path $work 'nadeulirang-app.tar.gz'
    & $tar -czf $file -C $bundle server web
    if ($LASTEXITCODE -ne 0) { throw '묶음을 만들지 못했다' }
    Write-Host ("묶음: {0} ({1:N0}MB)" -f $file, ((Get-Item $file).Length / 1MB))
    return $file
}

switch ($Command) {
    'setup' {
        Send-File (New-SourceArchive @('deploy')) 'nadeulirang-src.tar'
        Invoke-Server "mkdir -p nadeulirang-setup && tar -xf nadeulirang-src.tar -C nadeulirang-setup deploy && sudo bash nadeulirang-setup/deploy/setup.sh $Domain"
    }
    'env' {
        # 키는 명령줄이나 이 PC의 화면 기록에 남기지 않고 서버의 편집기에 바로 적는다.
        & ssh -t @options $server 'sudo nano /etc/nadeulirang/server.env'
    }
    'env-copy' {
        # 값은 명령줄이 아니라 표준 입력으로 보내고 화면에 찍지 않는다.
        $lines = foreach ($name in 'DATA_GO_KR_SERVICE_KEY', 'KAKAO_REST_API_KEY', 'KAKAO_CLIENT_SECRET', 'CULTURE_GO_KR_SERVICE_KEY') {
            $value = Get-Setting $name
            if (-not $value) { throw ".env에 $name 값이 없다" }
            "$name=$value"
        }
        Send-File (Join-Path $root 'deploy\env.sh') 'nadeulirang-env.sh'
        $lines | & ssh @options $server 'sudo bash nadeulirang-env.sh'
        if ($LASTEXITCODE -ne 0) { throw '키를 옮기지 못했다' }
    }
    { $_ -in 'build', 'app' } {
        $commit = (& git -C $root rev-parse --short $Ref).Trim()
        $id = "$(Get-Date -Format 'yyyyMMdd-HHmmss')-$commit"
        $bundle = New-Bundle $id | Select-Object -Last 1
        if ($Command -eq 'build') { break }
        Send-File (New-SourceArchive @('deploy')) 'nadeulirang-src.tar'
        Send-File $bundle 'nadeulirang-app.tar.gz'
        Invoke-Server "mkdir -p nadeulirang-setup && tar -xf nadeulirang-src.tar -C nadeulirang-setup deploy && sudo bash nadeulirang-setup/deploy/release.sh nadeulirang-app.tar.gz $id"
    }
    'data' {
        if ($File) {
            if (-not (Test-Path -PathType Leaf $File)) { throw "백업 파일이 없다: $File" }
            $dump = (Resolve-Path $File).Path
        } else {
            $dump = Join-Path $work 'local.dump'
            & (Join-Path $root '.local\pgsql\bin\pg_dump.exe') -h 127.0.0.1 -p 5432 -U postgres -w -Fc -f $dump nadeulirang
            if ($LASTEXITCODE -ne 0) { throw '로컬 DB를 받지 못했다. scripts\db.ps1 start 로 켰는지 본다' }
        }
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
    'deploy-on' {
        Invoke-Server 'sudo systemctl enable --now nadeulirang-deploy.timer && systemctl list-timers nadeulirang-deploy.timer --no-pager'
    }
    'deploy-off' {
        Invoke-Server 'sudo systemctl disable --now nadeulirang-deploy.timer'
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
        Invoke-Server "systemctl --no-pager --plain list-units 'nadeulirang-*' caddy.service postgresql@18-main.service --all; systemctl list-timers 'nadeulirang-*' --no-pager; free -h; df -h /; sudo journalctl -u nadeulirang-collect --no-pager -n 200 | grep -E '끝:|실패' | tail -n 12; readlink /srv/nadeulirang/current; sudo journalctl -u nadeulirang-deploy --no-pager -n 200 | grep -E '받기|배포 끝|실패|되돌린다|못했다' | tail -n 6"
    }
}
