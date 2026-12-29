#!/usr/bin/env bash
# GitHub이 빌드해 둔 새 묶음이 있으면 받아서 바꾼다. nadeulirang-deploy.timer가 2분마다 부른다.
#
# 흐름: 최신 Release 보기 → 이미 해 봤거나 지금보다 앞선 것이면 끝 → 수집 중이면 다음에 → 받아서 확인값 견주기 → DB 백업 → release.sh.
# 선택: 서버가 밖으로 물어보기만 하므로 22번 문을 더 열거나 서버 열쇠를 GitHub에 맡기지 않아도 된다. 저장소가 공개라 인증키도 없다.
#       실패한 버전은 다시 해 보지 않는다. release.sh가 앞 버전으로 되돌리고, 고쳐서 다시 푸시하면 새 버전으로 온다.
set -euo pipefail

repo=kimseongchwi/nadeulirang
state=/var/lib/nadeulirang-deploy
mkdir -p "$state"

latest="$(curl -fsS -m 20 --retry 2 -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/$repo/releases/latest")" || {
	echo "GitHub에 물어보지 못했다. 다음에 다시 본다"; exit 0; }
id="$(jq -r '.tag_name // ""' <<<"$latest")"
id="${id#deploy-}"
[[ "$id" =~ ^[0-9]{8}-[0-9]{6}-[0-9a-z]+$ ]] || exit 0
[ "$id" != "$(cat "$state/tried" 2>/dev/null || true)" ] || exit 0
# 이름이 시각으로 시작해 글자 순서가 곧 시간 순서다. PC에서 더 나중에 올린 버전을 앞의 것으로 덮지 않는다.
now="$(basename "$(readlink -f /srv/nadeulirang/current 2>/dev/null || true)")"
[[ "$id" > "$now" ]] || exit 0

# 수집하는 동안에는 바꾸지 않는다. 다시 켜면 관리자 화면에서 시작한 수집이 끊기고, 메모리도 모자란다(CollectLock의 잠금을 본다).
locks="$(cd / && runuser -u postgres -- psql -d nadeulirang -tAc "select count(*) from pg_locks where locktype = 'advisory'")"
[ "$locks" = 0 ] || { echo "수집 중이라 기다린다: $id"; exit 0; }

asset="$(jq -c '[.assets[] | select(.name == "nadeulirang-app.tar.gz")][0] // {}' <<<"$latest")"
url="$(jq -r '.browser_download_url // ""' <<<"$asset")"
digest="$(jq -r '.digest // ""' <<<"$asset")"
[[ "$url" == "https://github.com/$repo/releases/download/"* && "$digest" == sha256:* ]] || { echo "묶음이 아직 없다: $id"; exit 0; }

echo "== 받기: $id"
bundle="$state/nadeulirang-app.tar.gz"
curl -fsSL -m 300 --retry 2 -o "$bundle" "$url"
echo "${digest#sha256:}  $bundle" | sha256sum -c --quiet -
echo "$id" > "$state/tried"

# 테이블 변경은 되돌리지 못하므로 바꾸기 직전의 DB를 하나 남긴다. 날마다의 백업 3개를 밀어내지 않게 이름을 달리한다.
(cd / && runuser -u postgres -- pg_dump -Fc -d nadeulirang -f /var/backups/nadeulirang/before-deploy.bak)
code=0
bash /opt/nadeulirang/release.sh "$bundle" "$id" || code=$?
# 75: PC에서 올리는 중이라 못 했다. 해 본 것으로 치지 않고 다음에 다시 본다.
[ "$code" != 75 ] || rm -f "$state/tried"
exit "$code"
