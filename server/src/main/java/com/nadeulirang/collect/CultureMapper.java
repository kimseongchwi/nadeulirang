package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.nadeulirang.collect.Dates.Pair;
import com.nadeulirang.collect.Dates.Schedule;
import com.nadeulirang.collect.Fees.Fee;

import tools.jackson.databind.JsonNode;

/**
 * 한눈에보는문화정보의 원문(목록 행, 상세)을 가공한 값({@link SourceItem})으로 바꾼다.
 *
 * 문제: 목록에는 이름·기간·좌표만 있고, 주소·전화·요금은 상세에만 있다. 이 원천에는 수정 시각이 없다.
 * 흐름: (그 대상의 목록 원문 전부, 상세 원문 전부) → 값 하나. 저장된 원문을 매번 다시 보므로 '기존 값'을 따로 받지 않는다.
 * 선택: 가장 최근에 받은 원문부터 보고 처음 나오는 채워진 값을 쓴다. 그래서 값이 빠진 새 응답이 전에 받은 값을 지우지 않는다.
 *       목록과 상세의 기간이 다르면 고르지 않고 미확인으로 둔다. 요금 문장은 금액으로 바꾸지 않는다.
 *       사진(thumbnail, imgUrl)은 이용 조건을 확인하지 못해서 쓰지 않는다(docs/data.md '사진').
 */
public final class CultureMapper {

	private static final java.util.regex.Pattern RENTAL_NOTICE = java.util.regex.Pattern.compile("대관\\s*모집");

	public static final String SOURCE = "CULTURE_INFO";
	/** 전시 분야 목록. realmCode=D000을 준다. */
	public static final String LIST_OPERATION = "realm2";
	public static final String DETAIL_OPERATION = "detail2";

	private CultureMapper() {
	}

	/**
	 * @param sourceId 원천의 seq
	 * @param listRows 그 대상의 목록 원문 전부(받은 순서)
	 * @param details 그 대상의 상세 원문 전부(받은 순서)
	 */
	public static SourceItem toItem(String sourceId, List<JsonNode> listRows, List<JsonNode> details) {
		List<JsonNode> lists = listRows.reversed();
		List<JsonNode> detailRows = details.reversed();
		List<JsonNode> all = new ArrayList<>(lists);
		all.addAll(detailRows);

		BigDecimal longitude = null;
		BigDecimal latitude = null;
		for (JsonNode row : all) {
			BigDecimal x = TourApiMapper.coordinate(text(row, "gpsX"), 124, 132);
			BigDecimal y = TourApiMapper.coordinate(text(row, "gpsY"), 33, 39);
			// 경도와 위도는 한 쌍이다. 하나만 있으면 쓰지 않는다.
			if (x != null && y != null) {
				longitude = x;
				latitude = y;
				break;
			}
		}

		// 일정: 목록이 가장 최근에 말한 쌍과 상세가 가장 최근에 말한 쌍을 견준다. 다르면 미확인이다.
		Schedule schedule = Dates.resolve(Schedule.UNKNOWN, List.of(latestPair(lists), latestPair(detailRows)));

		String price = StandardRows.first(detailRows, "price");
		Fee fee = Fees.parse(price);

		// 전시 분야(D000)만 받지만, 분야 이름이 '전시'일 때만 전시로 본다. 그 밖은 검토 대기다.
		// 전시장을 빌릴 사람을 찾는 공고('정기 대관모집')도 전시로 올라온다. 가볼 곳이 아니라서 검토 대기로 둔다(2026-12-24 결정).
		//   이름에 '대관모집'·'대관 모집'이 그대로 있을 때만이다. '[대관] 나도 그려, 봄'처럼 대관으로 열리는 전시는 전시다.
		String title = unescape(StandardRows.first(all, "title"));
		boolean rental = title != null && RENTAL_NOTICE.matcher(title).find();
		Kind kind = "전시".equals(StandardRows.first(all, "realmName")) && !rental ? Kind.EXHIBITION : null;
		return new SourceItem(sourceId, null, null, null, null, kind, title,
				StandardRows.first(detailRows, "placeAddr"), null, sido(StandardRows.first(all, "area")), null, longitude, latitude, StandardRows.first(detailRows, "phone"),
				null, schedule.start(), schedule.end(), schedule.conflict(), price, fee.amount(), fee.status(), false, null);
	}

	/**
	 * 원천의 지역 이름(area: '서울', '서울시', '전북특별자치도')을 시도 코드로 맞춘다. 상세에 주소가 없는 전시의 지역이 미확인으로 남지 않게 한다.
	 * 맞추는 규칙은 주소 첫 단어와 같다(Regions). '서울시'처럼 줄임 이름에 '시'·'도'가 붙은 것만 떼고 한 번 더 본다.
	 */
	static String sido(String area) {
		if (area == null || area.isBlank()) {
			return null;
		}
		String name = area.trim();
		String code = Regions.of(null, name);
		return code != null || name.length() < 3 ? code : Regions.of(null, name.replaceFirst("[시도]$", ""));
	}

	/** 앞에서부터 보고 처음 나오는 유효한 (시작일, 종료일) 쌍. */
	private static Optional<Pair> latestPair(List<JsonNode> rows) {
		return rows.stream().map(row -> Dates.pair(text(row, "startDate"), text(row, "endDate"))).flatMap(Optional::stream).findFirst();
	}

	/** 원천은 제목의 꺾쇠·따옴표를 한 번 더 감싸 보낸다(&amp;lt; 등). 글자로 되돌리고, 겹쳐 온 빈칸은 하나로 줄인다. 화면에서는 HTML이 아니라 텍스트로만 쓴다. */
	static String unescape(String text) {
		return text == null ? null : Texts.unescape(text).replaceAll("[\\uFEFF\\u200B-\\u200D\\u2060]", "").replaceAll("\\s+", " ").strip();
	}

	private static String text(JsonNode node, String field) {
		return TourApiResponse.text(node, field);
	}

}
