#!/usr/bin/env bash
# 올라온 소스를 서버에서 빌드해 새 버전으로 바꾼다. PC에서 scripts/deploy.ps1 app 이 부른다.
#
#   sudo bash deploy/release.sh 소스.tar 커밋번호
#
# 흐름: 새 폴더(releases/시각-커밋)에 빌드 → current 링크를 새 폴더로 → 다시 켜기 → 살아 있는지 확인 → 아니면 앞 버전으로 되돌리기.
# 선택: 빌드하는 동안에는 앞 버전이 그대로 돌고, 바꿀 때만 잠깐 끊긴다. 최근 3개 버전만 남긴다.
#       DB 테이블 변경(Flyway)은 되돌리지 않는다. 앞 버전도 읽을 수 있게 열을 더하는 식으로만 바꾼다.
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "sudo로 실행한다"; exit 1; }
tarball="$(realpath "${1:?소스 묶음을 준다}")"
id="$(date +%Y%m%d-%H%M%S)-${2:-manual}"
releases=/srv/nadeulirang/releases
current=/srv/nadeulirang/current
release="$releases/$id"
previous="$(readlink -f "$current" 2>/dev/null || true)"
as_app() { runuser -u nadeulirang -- env HOME=/var/lib/nadeulirang PATH=/opt/node/bin:/usr/bin:/bin NEXT_TELEMETRY_DISABLED=1 "$@"; }

switched=0
trap '[ "$switched" = 1 ] || echo "빌드 실패. 돌던 버전은 그대로다. 만들다 만 폴더: $release"' EXIT

echo "== 소스 풀기: $id"
install -d -o nadeulirang -g nadeulirang "$release"
as_app tar -x -C "$release" < "$tarball"

echo "== 서버 빌드"
cd "$release/server"
as_app sh ./mvnw -q -B -DskipTests package
as_app sh -c 'cp target/server-*.jar app.jar'

echo "== 웹 빌드"
cd "$release/web"
# 화면에 들어가는 값과 버전 번호. 배포로 버전이 바뀌면 열려 있던 화면이 스스로 새로 받는다(Next.js deploymentId).
{ cat /etc/nadeulirang/web.env; echo; echo "NEXT_DEPLOYMENT_ID=$id"; } | as_app sh -c 'cat > .env.production.local'
as_app npm ci --no-audit --no-fund
as_app env NEXT_DEPLOYMENT_ID="$id" npm run build

healthy() {
	for _ in $(seq 60); do
		if curl -fsS -m 5 http://127.0.0.1:8080/api/health 2>/dev/null | grep -q '"db":true' &&
			curl -fsS -m 10 -o /dev/null http://127.0.0.1:3000/ 2>/dev/null; then return 0; fi
		sleep 2
	done
	return 1
}
switch_to() {
	ln -sfn "$1" "$current.new"
	mv -T "$current.new" "$current"
	systemctl restart nadeulirang-server nadeulirang-web
}

echo "== 바꾸기"
switched=1
switch_to "$release"
if ! healthy; then
	echo "새 버전이 살아나지 않았다. 기록:"
	journalctl -u nadeulirang-server -u nadeulirang-web -n 40 --no-pager
	if [ -n "$previous" ] && [ -d "$previous" ]; then
		echo "앞 버전으로 되돌린다: $previous"
		switch_to "$previous"
		if healthy; then echo "앞 버전이 다시 돈다"; else echo "앞 버전도 살아나지 않았다. 직접 봐야 한다"; fi
	fi
	exit 1
fi

# 지금 버전을 포함해 최근 3개만 남긴다.
find "$releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r | tail -n +4 | while read -r old; do
	rm -rf -- "/srv/nadeulirang/releases/${old:?}"
done
echo "배포 끝: $id"
