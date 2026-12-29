package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import tools.jackson.databind.JsonNode;

/**
 * 상세 화면에만 쓰는 값. 원천이 준 원문에서 조회할 때 꺼낸다(docs/data.md '상세 값 꺼내기').
 *
 * 문제: 운영시간·휴무·주차·교통·홈페이지·소개는 원천마다 필드 이름이 다르고, TourAPI는 종류(관광지·문화시설·행사)마다도 다르다.
 * 흐름: 원천 이름과 오퍼레이션별 원문(받은 순서) → 원천에 맞는 필드에서 꺼낸다 → 글자로 다듬는다({@link Texts}).
 * 선택: 테이블에 열을 더하지 않고 조회할 때 원문에서 꺼낸다. 상세는 한 번에 한 곳만 읽으므로 느리지 않고,
 *       규칙을 고쳐도 다시 가공할 것이 없다. 값은 원천 문장 그대로이며 해석하지 않는다(휴무일을 요일로 바꾸지 않는다).
 *       비어 있으면 null이고 화면은 그 줄을 '미확인'으로 적거나 보이지 않는다.
 *
 * @param venue 열리는 장소 이름(행사·전시)
 * @param feeNote 어른 요금 말고 더 알려 주는 요금. 첫 줄은 청소년·어린이, 다음 줄부터 기타 요금 문장이다
 * @param images 대표 사진 말고 더 있는 사진. 공공누리 제1유형만이다
 */
public record Extras(String venue, String hours, String closed, String feeNote, String parking, String transit, String homepage,
		String overview, List<String> images) {

	public static final Extras NONE = new Extras(null, null, null, null, null, null, null, null, List.of());

	/** 요금만 뺀 것(ValueReview에서 이 원천의 요금이 틀렸다고 정했을 때). */
	public Extras withoutFee() {
		return new Extras(venue, hours, closed, null, parking, transit, homepage, overview, images);
	}

	/** @param records 오퍼레이션 이름 → 그 원문들(먼저 받은 것이 앞) */
	public static Extras of(String source, Map<String, List<JsonNode>> records) {
		return switch (source) {
			case TourApiMapper.SOURCE -> tourApi(records);
			case "MUSEUM_STD" -> museum(rows(records, "tn_pubr_public_museum_artgr_info_api"));
			case "FESTIVAL_STD" -> festival(rows(records, "tn_pubr_public_cltur_fstvl_api"));
			case CultureMapper.SOURCE -> culture(records);
			case KcisaMapper.SOURCE -> KcisaMapper.extras(records.getOrDefault(KcisaMapper.OPERATION, List.of()));
			default -> NONE;
		};
	}

	private static Extras tourApi(Map<String, List<JsonNode>> records) {
		// TourAPI 상세 원문은 행의 배열이다. 가장 나중에 받은 것만 본다.
		JsonNode common = latest(records, "detailCommon2").path(0);
		JsonNode intro = latest(records, "detailIntro2").path(0);
		JsonNode info = latest(records, "detailInfo2");
		// 필드 이름이 종류마다 다르다: 관광지(12) usetime, 문화시설(14) usetimeculture, 행사(15) playtime.
		String parkingFee = firstText(text(intro, "parkingfee"), infoText(info, "주차요금"));
		String parking = join(firstText(text(intro, "parking"), text(intro, "parkingculture")),
				parkingFee == null ? null : "주차 요금: " + parkingFee);
		String homepage = Texts.url(TourApiResponse.text(common, "homepage"));
		Set<String> images = new LinkedHashSet<>();
		for (JsonNode image : latest(records, "detailImage2")) {
			String url = Photos.merge(null, TourApiResponse.text(image, "originimgurl"), TourApiResponse.text(image, "cpyrhtDivCd"));
			if (url != null) {
				images.add(url);
			}
		}
		return new Extras(text(intro, "eventplace"), firstText(text(intro, "usetime"), text(intro, "usetimeculture"), text(intro, "playtime")),
				firstText(text(intro, "restdate"), text(intro, "restdateculture")), null, parking, null,
				homepage != null ? homepage : Texts.url(TourApiResponse.text(intro, "eventhomepage")),
				firstText(text(common, "overview"), infoText(info, "행사소개")), List.copyOf(images));
	}

	private static Extras museum(List<JsonNode> rows) {
		String weekday = span(StandardRows.first(rows, "weekdayOperOpenHhmm"), StandardRows.first(rows, "weekdayOperColseHhmm"));
		String holiday = span(StandardRows.first(rows, "holidayOperOpenHhmm"), StandardRows.first(rows, "holidayCloseOpenHhmm"));
		// 시각이 같으면 한 줄로 합친다. '매일'로 바꾸지 않는다(토요일이 어디에 드는지 원천이 알려 주지 않는다).
		String hours = weekday != null && weekday.equals(holiday) ? "평일·공휴일 " + weekday
				: lines(weekday == null ? null : "평일 " + weekday, holiday == null ? null : "공휴일 " + holiday);
		String adult = StandardRows.first(rows, "adultChrge");
		String youth = StandardRows.first(rows, "yngbgsChrge");
		String child = StandardRows.first(rows, "childChrge");
		String etc = Texts.plusLines(StandardRows.first(rows, "etcChrgeInfo"));
		// 기타 요금이 뜻 없는 값이면 적지 않는다: '0'·'-'뿐이거나, 모두 무료인데 '무료'뿐인 것.
		if (etc != null && (etc.equals("0") || etc.equals("-") || (etc.equals("무료") && isZero(adult) && isZero(youth) && isZero(child)))) {
			etc = null;
		}
		String feeNote = lines(join(charge("청소년", youth), charge("어린이", child)), etc);
		return new Extras(null, hours, Texts.commaList(StandardRows.first(rows, "rstdeInfo")), feeNote, null,
				Texts.plusLines(StandardRows.first(rows, "trnsportInfo")), Texts.url(StandardRows.first(rows, "homepageUrl")),
				overview(Texts.plain(StandardRows.first(rows, "fcltyIntrcn"))), List.of());
	}

	/** 소개에 엑셀 수식 오류 글자만 넘어온 곳이 있다(NAME?). 소개가 없는 것으로 본다. */
	private static String overview(String text) {
		return text != null && text.matches("#?(NAME\\?|N/A|REF!|VALUE!|DIV/0!|NULL!)") ? null : text;
	}

	private static Extras festival(List<JsonNode> rows) {
		return new Extras(Texts.commaList(StandardRows.first(rows, "opar")), null, null, null, null, null,
				Texts.url(StandardRows.first(rows, "homepageUrl")), Texts.commaList(StandardRows.first(rows, "fstvlCo")), List.of());
	}

	private static Extras culture(Map<String, List<JsonNode>> records) {
		// 상세를 먼저, 나중에 받은 것부터 본다. 사진은 이용 조건을 확인하지 못해 쓰지 않는다.
		List<JsonNode> rows = new ArrayList<>(records.getOrDefault(CultureMapper.DETAIL_OPERATION, List.of()).reversed());
		rows.addAll(records.getOrDefault(CultureMapper.LIST_OPERATION, List.of()).reversed());
		String homepage = Texts.url(StandardRows.first(rows, "url"));
		return new Extras(Texts.plain(StandardRows.first(rows, "place")), null, null, null, null, null,
				homepage != null ? homepage : Texts.url(StandardRows.first(rows, "placeUrl")), Texts.plain(StandardRows.first(rows, "contents1")),
				List.of());
	}

	/** 표준데이터의 행을 기준일이 최근인 것부터. */
	private static List<JsonNode> rows(Map<String, List<JsonNode>> records, String operation) {
		return StandardRows.latestFirst(records.getOrDefault(operation, List.of()));
	}

	private static JsonNode latest(Map<String, List<JsonNode>> records, String operation) {
		List<JsonNode> list = records.getOrDefault(operation, List.of());
		return list.isEmpty() ? tools.jackson.databind.node.MissingNode.getInstance() : list.getLast();
	}

	private static String text(JsonNode row, String field) {
		return Texts.plain(TourApiResponse.text(row, field));
	}

	/** detailInfo2에서 이름이 같은 행의 글. */
	private static String infoText(JsonNode info, String name) {
		for (JsonNode row : info) {
			if (name.equals(TourApiResponse.text(row, "infoname"))) {
				return text(row, "infotext");
			}
		}
		return null;
	}

	/** "09:00~18:00". 여는 시각과 닫는 시각이 둘 다 있어야 하고, 둘 다 00:00이면 적지 않은 것으로 본다. */
	private static String span(String open, String close) {
		if (open == null || close == null || (open.equals("00:00") && close.equals("00:00"))) {
			return null;
		}
		return open + "~" + close;
	}

	private static boolean isZero(String value) {
		return value != null && value.matches("0+");
	}

	/** "청소년 1,000원", "어린이 무료". 숫자가 아니면 금액으로 읽지 않고, 10만 이상이면 원천 값 그대로 적는다. */
	private static String charge(String label, String value) {
		if (value == null || !value.matches("\\d{1,9}")) {
			return null;
		}
		BigDecimal amount = new BigDecimal(value);
		if (amount.compareTo(Fees.IMPLAUSIBLE) >= 0) {
			return label + " " + value + "(원천 값 그대로)";
		}
		return label + " " + (amount.signum() == 0 ? "무료" : NumberFormat.getIntegerInstance(Locale.KOREA).format(amount) + "원");
	}

	private static String firstText(String... values) {
		for (String value : values) {
			if (value != null) {
				return value;
			}
		}
		return null;
	}

	private static String lines(String a, String b) {
		return a == null ? b : b == null ? a : a + "\n" + b;
	}

	private static String join(String a, String b) {
		return a == null ? b : b == null ? a : a + " · " + b;
	}

}
