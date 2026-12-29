#!/usr/bin/env bash
# 하루치 수집. nadeulirang-collect.service가 날마다 부른다(로컬의 scripts/collect.ps1과 같은 명령을 쓴다).
#
# 문제: TourAPI 상한(24시간 800회)은 지난 24시간의 호출을 센다. 하루에 800회를 다 쓰면, 다음 날 같은 시각에는 아직 어제 것이
#       남아 있어 첫 호출부터 막히고 목록을 못 받는다.
# 선택: 하루 합계를 700회 안쪽으로 잡는다(목록 약 275회 + 상세 105건×4회). 일요일에는 숨김 확인(약 145회)이 있어 상세를 65건으로 줄인다.
#       한눈에보는문화정보는 제공이 끝나 부르지 않고(2026-12-29), 전시정보(통합)를 대신 받는다.
#       행사가 48시간 안에 새로워지도록 목록은 날마다 받는다. 한 원천이 실패해도 나머지는 계속한다.
set -uo pipefail

JAVA="${JAVA:-/usr/bin/java}"
failed=0

collect() {
	echo "== 수집: $*"
	"$JAVA" -Xmx256m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -jar app.jar --spring.main.web-application-type=none "$@" || { echo "실패: $*"; failed=1; }
}

if [ "$(TZ=Asia/Seoul date +%u)" = 7 ]; then
	collect --collect.run=tourapi --collect.detail-items=65 --collect.daily-limit=800
	collect --collect.run=tourapi --collect.hidden=true --collect.daily-limit=800
	collect --collect.run=museum --collect.daily-limit=8000
else
	collect --collect.run=tourapi --collect.detail-items=105 --collect.daily-limit=800
fi
collect --collect.run=festival --collect.daily-limit=8000
collect --collect.run=exhibition --collect.daily-limit=300

exit "$failed"
