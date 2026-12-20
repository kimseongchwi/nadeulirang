package com.nadeulirang.collect;

import java.time.Duration;
import java.time.OffsetDateTime;

/**
 * 신선도 규칙(docs/data.md '신선도').
 *
 * 문제: 저장한 값은 받은 뒤로 낡는다. 행사는 날짜가 바뀌기 쉬워 빨리 낡고, 시설은 천천히 낡는다.
 * 흐름: (종류, 마지막으로 성공한 조회 시각, 지금) → 오래됐는지. 화면의 '갱신 지연'·'오래된 정보' 표시와 상세를 다시 받을 차례에 쓴다.
 * 선택: 경계는 문서대로다. 표시는 그 시간을 '넘어야' 오래된 것이고, 재조회는 그 날수가 '되면' 한다.
 *       여기서 보는 것은 우리가 조회한 시각이다. 원천이 알려 준 수정 시각이 오래됐는지는 따로 본다.
 */
public final class Freshness {

	private static final Duration EVENT_STALE = Duration.ofHours(48);
	private static final Duration FACILITY_STALE = Duration.ofDays(30);
	private static final Duration EVENT_DETAIL = Duration.ofDays(7);
	private static final Duration FACILITY_DETAIL = Duration.ofDays(30);

	private Freshness() {
	}

	/** 시설(늘 여는 곳)인가. 종류가 정해지지 않은 것은 더 엄한 쪽인 행사로 본다. */
	private static boolean facility(Kind kind) {
		return kind == Kind.MUSEUM || kind == Kind.CULTURAL_SITE;
	}

	/** 행사는 '갱신 지연', 시설은 '오래된 정보'로 보여 줄 것인가. */
	public static boolean stale(Kind kind, OffsetDateTime lastSuccess, OffsetDateTime now) {
		return lastSuccess == null || Duration.between(lastSuccess, now).compareTo(facility(kind) ? FACILITY_STALE : EVENT_STALE) > 0;
	}

	/** 상세를 받은 뒤 이만큼 지나면 다시 받는다. */
	public static Duration detailAge(Kind kind) {
		return facility(kind) ? FACILITY_DETAIL : EVENT_DETAIL;
	}

	public static boolean detailDue(Kind kind, OffsetDateTime detailFetchedAt, OffsetDateTime now) {
		return detailFetchedAt == null || Duration.between(detailFetchedAt, now).compareTo(detailAge(kind)) >= 0;
	}

}
