package com.nadeulirang.collect;

import java.time.LocalDate;

/**
 * 공고를 앱에서 숨기는 규칙(2026-12-28 결정).
 *
 * 문제: 끝난 행사가 계속 쌓인다. 그렇다고 저절로 지우면 되돌릴 수 없다.
 * 흐름: (원천의 비표출, 관리자가 정한 값, 종류, 종료일, 오늘) → 숨기는 까닭. 끝난 지 6개월이 지나면 저절로 숨고, 지우는 것은 관리자만 한다.
 * 선택: 날짜로 그때그때 계산해 예약 작업이 필요 없다. 원천이 비표출로 돌린 것은 관리자도 풀지 않는다(원천의 뜻을 따른다).
 *       목록을 거르는 조건은 SQL이라 같은 규칙을 {@link #SQL}에도 적었다. 하나를 고치면 다른 하나도 고친다.
 */
public final class Hiding {

	private static final int MONTHS = 6;

	/** 끝난 지 6개월이 지난 곳. place의 칸 이름을 쓰고 :today가 필요하다. */
	public static final String EXPIRED_SQL = "coalesce(kind not in ('MUSEUM', 'CULTURAL_SITE') and end_date + interval '" + MONTHS
			+ " months' <= cast(:today as date), false)";

	/** 관리자가 숨겼거나 6개월이 지난 곳. place의 칸 이름을 쓰고 :today가 필요하다. 원천의 비표출(hidden)은 넣지 않는다. */
	public static final String SQL = "(coalesce(visibility = 'HIDE', false) or (visibility is distinct from 'SHOW' and " + EXPIRED_SQL
			+ "))";

	private Hiding() {
	}

	/** SOURCE: 원천이 비표출로 돌림. ADMIN: 관리자가 숨김. EXPIRED: 끝난 지 6개월이 지남. RENTAL: 전시장을 빌릴 사람을 찾는 공고라 앱에 내지 않음(CultureMapper). */
	public enum Reason {
		SOURCE, ADMIN, EXPIRED, RENTAL
	}

	/** 저절로 숨는 날. 늘 여는 곳이거나 종료일을 모르면 null이다. */
	public static LocalDate hidesOn(Kind kind, LocalDate end) {
		return end == null || kind == null || kind == Kind.MUSEUM || kind == Kind.CULTURAL_SITE ? null : end.plusMonths(MONTHS);
	}

	/** @param visibility 관리자가 정한 값(HIDE·SHOW, 없으면 null). @return 숨기는 까닭. 보이면 null */
	public static Reason of(boolean sourceHidden, String visibility, Kind kind, LocalDate end, LocalDate today) {
		if (sourceHidden) {
			return Reason.SOURCE;
		}
		if ("HIDE".equals(visibility)) {
			return Reason.ADMIN;
		}
		LocalDate day = hidesOn(kind, end);
		return !"SHOW".equals(visibility) && day != null && !day.isAfter(today) ? Reason.EXPIRED : null;
	}

}
