#!/usr/bin/env bash
# 빌드된 묶음을 새 버전으로 바꾼다. 서버의 autodeploy.sh(자동 배포)나 PC의 scripts/deploy.ps1 app 이 부른다.
#
#   sudo bash deploy/release.sh 묶음.tar.gz 버전이름
#
# 묶음 안: server/app.jar(Spring), web/(Next.js standalone: server.js와 실행에 필요한 파일만)
# 흐름: 새 폴더(releases/버전)에 풀기 → current 링크를 새 폴더로 → 다시 켜기 → 살아 있는지 확인 → 아니면 앞 버전으로 되돌리기.
# 선택: 서버(메모리 1GB)에서 빌드하면 메모리가 모자라 PC에서 빌드한다. 디스크가 10GB라 최근 2개 버전만 남긴다.
#       DB 테이블 변경(Flyway)은 되돌리지 않는다. 앞 버전도 읽을 수 있게 열을 더하는 식으로만 바꾼다.
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "sudo로 실행한다"; exit 1; }
# 자동 배포와 PC에서 올리는 것이 겹치지 않게 한 번에 하나만 돈다.
exec 9> /run/nadeulirang-release.lock
flock -n 9 || { echo "다른 배포가 돌고 있다. 끝난 뒤 다시 한다"; exit 75; }
bundle="$(realpath "${1:?묶음을 준다}")"
id="${2:?버전 이름을 준다}"
[[ "$id" =~ ^[0-9]{8}-[0-9]{6}-[0-9a-z]+$ ]] || { echo "버전 이름 모양이 아니다: $id"; exit 1; }
releases=/srv/nadeulirang/releases
current=/srv/nadeulirang/current
release="$releases/$id"
previous="$(readlink -f "$current" 2>/dev/null || true)"

switched=0
trap '[ "$switched" = 1 ] || echo "풀기 실패. 돌던 버전은 그대로다. 만들다 만 폴더: $release"' EXIT

echo "== 풀기: $id"
install -d -o nadeulirang -g nadeulirang "$release"
runuser -u nadeulirang -- tar -xz -C "$release" < "$bundle"
for need in server/app.jar web/server.js web/.next/static; do
	[ -e "$release/$need" ] || { echo "묶음에 $need 가 없다"; exit 1; }
done
rm -f -- "$bundle"

healthy() {
	for _ in $(seq 90); do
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

# 지금 버전을 포함해 최근 2개만 남긴다.
find "$releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r | tail -n +3 | while read -r old; do
	rm -rf -- "/srv/nadeulirang/releases/${old:?}"
done
echo "배포 끝: $id"
