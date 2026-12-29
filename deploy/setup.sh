#!/usr/bin/env bash
# 새 서버(Ubuntu 24.04, x86_64)를 나들이랑이 돌 수 있게 준비한다. PC에서 scripts/deploy.ps1 setup 이 부른다.
#
#   sudo bash deploy/setup.sh               도메인 없이(http://서버주소)
#   sudo bash deploy/setup.sh example.com   도메인과 HTTPS(도메인이 이 서버를 가리킨 뒤에)
#
# 흐름: 스왑 → 프로그램(Java 21, PostgreSQL 18, Caddy, Node.js) → 전용 계정과 폴더 → DB와 비밀번호 → 서비스와 예약 → Caddy 설정.
# 선택: 도커 없이 Ubuntu 서비스(systemd)로 켠다. 메모리 1GB·디스크 10GB(NCP Micro)에 맞춰 가볍게 둔다. 빌드는 PC에서 한다.
#       여러 번 돌려도 된다. 이미 있는 DB·비밀번호·키는 그대로 두고 설정 파일만 새로 쓴다.
# 설치 방법은 공식 안내를 따랐다(2026-12-22 확인):
#   https://caddyserver.com/docs/install · https://www.postgresql.org/download/linux/ubuntu/ · https://nodejs.org/dist/
set -euo pipefail

DOMAIN="${1:-}"
NODE_VERSION=24.21.0
NODE_SHA256=fd8e59d5a511510f6a298afb548f18c7d2b1be404d8b4a27d94fbe49f56cb2d6
HERE="$(cd "$(dirname "$0")" && pwd)"
export DEBIAN_FRONTEND=noninteractive

[ "$(id -u)" = 0 ] || { echo "sudo로 실행한다"; exit 1; }
[ "$(uname -m)" = x86_64 ] || { echo "x86_64 서버만 지원한다: $(uname -m)"; exit 1; }
if [ -n "$DOMAIN" ] && ! [[ "$DOMAIN" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$ ]]; then
	echo "도메인 모양이 아니다: $DOMAIN (https:// 없이 적는다)"; exit 1
fi

echo "== 시간대와 스왑"
timedatectl set-timezone Asia/Seoul
# 수집이 돌 때처럼 메모리가 잠깐 모자라도 멈추지 않게 디스크 2GB를 메모리처럼 쓴다. 디스크가 느려 꼭 필요할 때만 쓰게 한다.
if ! grep -q '^/swapfile ' /etc/fstab; then
	fallocate -l 2G /swapfile
	chmod 600 /swapfile
	mkswap /swapfile
	echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
swapon -a
echo 'vm.swappiness=10' > /etc/sysctl.d/90-nadeulirang.conf
sysctl -q -p /etc/sysctl.d/90-nadeulirang.conf

echo "== 프로그램"
apt-get update
apt-get install -y curl jq ca-certificates gpg openssl xz-utils debian-keyring debian-archive-keyring apt-transport-https postgresql-common openjdk-21-jre-headless
/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y --no-install-recommends postgresql-18 caddy
apt-get clean

# Node.js는 로컬과 같은 버전을 공식 배포본으로 받아 확인값을 견준 뒤 푼다. 버전마다 폴더를 따로 두고 링크만 바꾼다.
node_dir="/opt/node-v$NODE_VERSION"
if [ ! -x "$node_dir/bin/node" ]; then
	curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-x64.tar.xz" -o /tmp/nadeulirang-node.tar.xz
	echo "$NODE_SHA256  /tmp/nadeulirang-node.tar.xz" | sha256sum -c -
	mkdir -p "$node_dir"
	tar -xJf /tmp/nadeulirang-node.tar.xz -C "$node_dir" --strip-components=1
	rm /tmp/nadeulirang-node.tar.xz
fi
ln -sfn "$node_dir" /opt/node

echo "== 기록 보관"
# 오류 기록에는 접속 주소가 남을 수 있어 30일이 지나면 지운다(개인정보 처리방침 제1조). 하루씩 나눠야 날짜대로 지워진다.
# /var/log/syslog에는 따로 적지 않는다. 같은 기록이 다른 기간으로 한 번 더 남고 디스크도 쓴다.
install -d /etc/systemd/journald.conf.d
cat > /etc/systemd/journald.conf.d/nadeulirang.conf <<'CONF'
[Journal]
MaxRetentionSec=30day
MaxFileSec=1day
SystemMaxUse=200M
ForwardToSyslog=no
CONF
systemctl restart systemd-journald

echo "== 계정과 폴더"
# 앱은 로그인할 수 없는 전용 계정으로 돈다.
id nadeulirang >/dev/null 2>&1 || useradd --system --user-group --create-home --home-dir /var/lib/nadeulirang --shell /usr/sbin/nologin nadeulirang
install -d -o nadeulirang -g nadeulirang /srv/nadeulirang /srv/nadeulirang/releases
install -d -o root -g nadeulirang -m 750 /etc/nadeulirang
install -d -o postgres -g postgres -m 750 /var/backups/nadeulirang

echo "== DB와 설정 값"
# 비밀번호는 여기서 한 번 만들어 server.env에만 둔다. 화면에 찍지 않는다.
if [ ! -f /etc/nadeulirang/server.env ]; then
	password="$(openssl rand -hex 24)"
	umask 077
	cat > /etc/nadeulirang/server.env <<ENV
# Spring 서버와 수집 명령이 읽는다. 값에 따옴표를 붙이지 않는다.
# 공공데이터 인증키(data.go.kr 일반 인증키의 Decoding 값)를 = 뒤에 적는다.
DATA_GO_KR_SERVICE_KEY=
# 문화공공데이터광장의 전시정보(통합) 인증키.
CULTURE_GO_KR_SERVICE_KEY=
DB_URL=jdbc:postgresql://127.0.0.1:5432/nadeulirang
DB_USER=nadeulirang
DB_PASSWORD=$password
# 바깥에서 바로 부르지 못하게 이 서버 안에서만 받는다.
SERVER_ADDRESS=127.0.0.1
ENV
	umask 022
fi
chown root:nadeulirang /etc/nadeulirang/server.env
chmod 640 /etc/nadeulirang/server.env

# DB도 메모리를 적게 쓰게 한다. 데이터가 수십 MB라 이 크기로 충분하다. 처음이거나 값이 바뀌었을 때만 다시 켠다.
pg_conf=/etc/postgresql/18/main/conf.d/nadeulirang.conf
cat > /tmp/nadeulirang-pg.conf <<'CONF'
shared_buffers = 64MB
effective_cache_size = 256MB
maintenance_work_mem = 32MB
max_connections = 30
io_method = sync
jit = off
CONF
if ! cmp -s /tmp/nadeulirang-pg.conf "$pg_conf"; then
	install -m 644 /tmp/nadeulirang-pg.conf "$pg_conf"
	systemctl restart postgresql@18-main
fi
rm /tmp/nadeulirang-pg.conf

# 계정 비밀번호를 server.env와 맞춘다. 명령줄에 남지 않게 표준 입력으로 준다.
password="$(sed -n 's/^DB_PASSWORD=//p' /etc/nadeulirang/server.env)"
cd /
runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q <<SQL
select 'create role nadeulirang login' where not exists (select from pg_roles where rolname = 'nadeulirang') \gexec
alter role nadeulirang password '$password';
SQL
# 정렬 순서가 로컬과 같게 로캘 C로 만든다.
runuser -u postgres -- psql -tAc "select 1 from pg_database where datname = 'nadeulirang'" | grep -q 1 ||
	runuser -u postgres -- createdb -O nadeulirang -E UTF8 --locale=C -T template0 nadeulirang

echo "== 서비스와 예약"
install -m 644 "$HERE"/systemd/* /etc/systemd/system/
install -d /opt/nadeulirang
install -m 755 "$HERE"/collect.sh "$HERE"/backup.sh "$HERE"/restore.sh "$HERE"/release.sh "$HERE"/autodeploy.sh /opt/nadeulirang/
systemctl daemon-reload
systemctl enable nadeulirang-server nadeulirang-web
systemctl enable --now nadeulirang-backup.timer
# 수집 예약은 켜지 않는다. 키를 넣고 데이터를 옮긴 뒤 켠다(scripts/deploy.ps1 collect-on). 자동 배포도 같다(deploy-on).

echo "== Caddy"
# 도메인을 한 번 주면 기억해 둔다. 다음에 도메인 없이 돌려도 HTTPS가 풀리지 않는다.
[ -z "$DOMAIN" ] || echo "$DOMAIN" > /etc/nadeulirang/domain
[ ! -s /etc/nadeulirang/domain ] || DOMAIN="$(cat /etc/nadeulirang/domain)"
sed "s/^{\$SITE} {/${DOMAIN:-:80} {/" "$HERE/Caddyfile" > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl reload-or-restart caddy

echo "준비 끝. 주소: ${DOMAIN:-도메인 없음(http만)}"
