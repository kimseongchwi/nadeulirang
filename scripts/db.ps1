# 로컬 PostgreSQL(무설치판)을 만들고 켜고 끈다.
# 프로그램은 .local\pgsql, 데이터는 .local\pgdata에 둔다. 둘 다 Git에서 제외된다.
# 127.0.0.1:5432에서만 받고 비밀번호 없이 접속한다(로컬 개발 전용).
# 관리 계정은 postgres다. 프로젝트마다 같은 이름의 계정과 DB를 하나씩 만든다(여기서는 nadeulirang).
#
# 쓰는 법:
#   .\scripts\db.ps1 init     처음 한 번: 데이터 폴더와 nadeulirang DB를 만든다
#   .\scripts\db.ps1 start    켠다
#   .\scripts\db.ps1 stop     끈다
#   .\scripts\db.ps1 status   켜져 있는지 본다
param(
    [ValidateSet('init', 'start', 'stop', 'status')]
    [string]$Command = 'status'
)

$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$bin = Join-Path $root '.local\pgsql\bin'
$data = Join-Path $root '.local\pgdata'
$log = Join-Path $root '.local\postgres.log'
$port = 5432
$admin = 'postgres'
$user = 'nadeulirang'
$db = 'nadeulirang'

if (-not (Test-Path (Join-Path $bin 'pg_ctl.exe'))) {
    Write-Output "PostgreSQL 프로그램이 없다: $bin (.local\pgsql에 무설치판을 풀어 둔다)"
    exit 1
}

function Start-Db {
    & "$bin\pg_ctl.exe" -D $data -l $log -o "-p $port -c listen_addresses=127.0.0.1" -w start
}

switch ($Command) {
    'init' {
        if (Test-Path (Join-Path $data 'PG_VERSION')) {
            Write-Output "이미 만들어져 있다: $data"
        }
        else {
            & "$bin\initdb.exe" -D $data -U $admin -A trust -E UTF8 --locale=C
        }
        & "$bin\pg_ctl.exe" -D $data status | Out-Null
        if ($LASTEXITCODE -ne 0) { Start-Db }
        $exists = & "$bin\psql.exe" -h 127.0.0.1 -p $port -U $admin -d postgres -tAc "select 1 from pg_database where datname = '$db'"
        if ($exists -ne '1') {
            & "$bin\psql.exe" -h 127.0.0.1 -p $port -U $admin -d postgres -qc "create role $user login"
            & "$bin\createdb.exe" -h 127.0.0.1 -p $port -U $admin -O $user -E UTF8 $db
            Write-Output "DB를 만들었다: $db"
        }
    }
    'start' { Start-Db }
    'stop' { & "$bin\pg_ctl.exe" -D $data -m fast -w stop }
    'status' { & "$bin\pg_ctl.exe" -D $data status }
}
