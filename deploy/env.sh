#!/usr/bin/env bash
# PC의 .env에 있는 키를 서버의 server.env에 넣는다. PC에서 scripts/deploy.ps1 env-copy 가 부른다.
#
# 흐름: 표준 입력으로 '이름=값' 줄을 받는다 → 정해 둔 이름만 골라 server.env에서 바꾼다(나머지 줄은 그대로) → 켜져 있으면 Spring을 다시 켠다.
# 선택: 명령줄과 화면에 값이 남지 않게 표준 입력으로 받고, 끝나면 이름만 적는다. SITE_URL은 setup에서 정한 도메인으로 만든다.
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "sudo로 실행한다"; exit 1; }
file="${ENV_FILE:-/etc/nadeulirang/server.env}"
names='DATA_GO_KR_SERVICE_KEY|KAKAO_REST_API_KEY|KAKAO_CLIENT_SECRET|CULTURE_GO_KR_SERVICE_KEY'
umask 077
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Windows에서 온 줄바꿈과 보이지 않는 글자를 뺀다.
tr -cd '\12\40-\176' | grep -E "^($names)=." > "$work/in" || true
[ "$(cut -d= -f1 "$work/in" | sort -u | wc -l)" = 4 ] || { echo "키 네 개가 모두 오지 않았다. 아무것도 바꾸지 않았다"; exit 1; }
[ ! -s /etc/nadeulirang/domain ] || echo "SITE_URL=https://$(cat /etc/nadeulirang/domain)" >> "$work/in"

{ grep -vE "^($(cut -d= -f1 "$work/in" | paste -sd'|'))=" "$file" || true; cat "$work/in"; } > "$work/out"
# 새로 만들지 않고 내용만 바꿔 소유자와 권한을 지킨다.
cat "$work/out" > "$file"
echo "적은 값: $(cut -d= -f1 "$work/in" | paste -sd' ')"
[ "${ENV_FILE:-}" ] || systemctl try-restart nadeulirang-server
