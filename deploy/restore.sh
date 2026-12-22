#!/usr/bin/env bash
# pg_dump 파일로 서버의 DB를 통째로 바꾼다. 처음에 PC의 데이터를 옮길 때와, 백업에서 되살릴 때 쓴다.
#
#   sudo bash /opt/nadeulirang/restore.sh 파일            서버에 데이터가 있으면 멈춘다
#   sudo bash /opt/nadeulirang/restore.sh 파일 --replace  지금 데이터를 백업해 두고 바꾼다
#
# 흐름: 새 DB에 먼저 부어 보고, 끝까지 성공했을 때만 이름을 바꿔 끼운다. 중간에 실패하면 지금 DB는 그대로다.
#       바꾸기 전의 DB는 지우지 않고 nadeulirang_old로 남긴다(다음에 또 바꾸면 그때 지운다).
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "sudo로 실행한다"; exit 1; }
file="$(realpath "${1:?백업 파일을 준다}")"
sql() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -qtA "$@"; }
cd /

if systemctl is-active -q nadeulirang-collect; then echo "수집이 돌고 있다. 끝난 뒤에 한다"; exit 1; fi

rows=0
if [ "$(sql -d nadeulirang -c "select to_regclass('public.place') is not null")" = t ]; then
	rows="$(sql -d nadeulirang -c 'select count(*) from place')"
fi
if [ "$rows" != 0 ]; then
	[ "${2:-}" = --replace ] || { echo "서버 DB에 이미 ${rows}곳이 있다. 바꾸려면 --replace를 붙인다"; exit 1; }
	runuser -u postgres -- /opt/nadeulirang/backup.sh
fi

sql -d postgres -c 'drop database if exists nadeulirang_new'
runuser -u postgres -- createdb -O nadeulirang -E UTF8 --locale=C -T template0 nadeulirang_new
# 파일은 root가 읽어 표준 입력으로 준다(postgres 계정이 읽을 수 없는 자리에 있어도 되게).
runuser -u postgres -- pg_restore --no-owner --no-privileges --role=nadeulirang --exit-on-error -d nadeulirang_new < "$file"

running=0
if systemctl is-active -q nadeulirang-server; then running=1; systemctl stop nadeulirang-server; fi
sql -d postgres -c 'drop database if exists nadeulirang_old'
sql -d postgres -c 'alter database nadeulirang rename to nadeulirang_old'
sql -d postgres -c 'alter database nadeulirang_new rename to nadeulirang'
[ "$running" = 0 ] || systemctl start nadeulirang-server
echo "옮김 끝: place $(sql -d nadeulirang -c 'select count(*) from place')곳"
