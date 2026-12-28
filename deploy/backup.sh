#!/usr/bin/env bash
# DB를 파일로 남기고 최근 3개만 둔다(디스크가 10GB다). nadeulirang-backup.service가 postgres 계정으로 부른다.
# 같은 서버의 디스크에 두므로 서버째 잃으면 함께 사라진다. PC로도 받아 둔다(scripts/deploy.ps1 backup).
set -euo pipefail
umask 027

DIR="${BACKUP_DIR:-/var/backups/nadeulirang}"
file="$DIR/nadeulirang-$(date +%Y%m%d-%H%M%S).dump"
pg_dump -Fc -d nadeulirang -f "$file.part"
# 다 쓴 뒤에 이름을 바꾼다. 중간에 멈춘 파일을 백업으로 착각하지 않게 하려는 것이다.
mv "$file.part" "$file"
find "$DIR" -maxdepth 1 -name 'nadeulirang-*.dump' -printf '%f\n' | sort -r | tail -n +4 | while read -r old; do
	rm -- "${DIR:?}/${old:?}"
done
echo "$file"
