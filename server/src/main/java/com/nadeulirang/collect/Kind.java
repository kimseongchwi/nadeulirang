package com.nadeulirang.collect;

import java.util.Optional;

/**
 * 우리가 보여 주는 종류 다섯 가지.
 *
 * 문제: TourAPI는 종류를 타입(12·14·15)과 새 분류체계 코드(lclsSystm1~3)로 준다. 이름에 '축제'가 있다고 축제는 아니다.
 * 선택: 사람이 검토한 코드 조합만 종류로 바꾸고, 나머지는 비워 '검토 대기'로 둔다(docs/data.md '종류 매핑').
 */
public enum Kind {

	FESTIVAL, EVENT, EXHIBITION, MUSEUM, CULTURAL_SITE;

	public static Optional<Kind> of(String contentTypeId, String lcls1, String lcls2, String lcls3) {
		if ("15".equals(contentTypeId)) {
			if ("EV01".equals(lcls2)) {
				return Optional.of(FESTIVAL);
			}
			if ("EV030100".equals(lcls3)) {
				return Optional.of(EXHIBITION);
			}
			if ("EV02".equals(lcls2) || "EV03".equals(lcls2)) {
				return Optional.of(EVENT);
			}
		}
		if ("14".equals(contentTypeId) && "VE070100".equals(lcls3)) {
			return Optional.of(MUSEUM);
		}
		// 타입 12는 HS(역사관광)만 문화관광지다. VE(문화관광)는 도시공원·휴게소까지 섞여 있어 검토 대기로 둔다.
		if ("12".equals(contentTypeId) && "HS".equals(lcls1)) {
			return Optional.of(CULTURAL_SITE);
		}
		return Optional.empty();
	}

}
