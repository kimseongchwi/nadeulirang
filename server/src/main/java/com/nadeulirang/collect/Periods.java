package com.nadeulirang.collect;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * 기간 규칙(docs/data.md '기간(period)').
 *
 * 문제: '진행 중'인지는 날이 바뀌면 달라진다. 저장해 두면 자정이 지난 뒤 틀린 값이 된다.
 * 흐름: (종류, 시작일, 종료일, 오늘) → 기간. 조회할 때마다 서울 날짜로 계산하고 DB에 저장하지 않는다.
 * 선택: 시작일과 종료일을 모두 포함한다. 박물관·문화관광지는 날짜와 상관없이 늘 여는 곳이다.
 *       취소와 종료 확정은 사람이 공식 공지를 확인해서만 정하는데, 아직 그 기록을 두는 곳이 없어 여기서는 만들지 않는다.
 */
public final class Periods {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	/** 홈의 '곧 시작'에 넣는 날수: 내일부터 오늘+14일까지. */
	private static final int SOON_DAYS = 14;

	private Periods() {
	}

	public enum Period {
		ONGOING, UPCOMING, PERMANENT, ENDED, CANCELLED, UNKNOWN
	}

	public static LocalDate today(Instant now) {
		return LocalDate.ofInstant(now, SEOUL);
	}

	public static Period of(Kind kind, LocalDate start, LocalDate end, LocalDate today) {
		if (kind == Kind.MUSEUM || kind == Kind.CULTURAL_SITE) {
			return Period.PERMANENT;
		}
		if (start == null || end == null) {
			return Period.UNKNOWN;
		}
		if (end.isBefore(today)) {
			return Period.ENDED;
		}
		if (start.isAfter(today)) {
			return Period.UPCOMING;
		}
		return Period.ONGOING;
	}

	public static boolean startsSoon(LocalDate start, LocalDate today) {
		return start != null && start.isAfter(today) && !start.isAfter(today.plusDays(SOON_DAYS));
	}

}
