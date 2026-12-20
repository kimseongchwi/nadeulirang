package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import com.nadeulirang.collect.Fees.Fee;
import com.nadeulirang.collect.Fees.FeeClaim;

import tools.jackson.databind.JsonNode;

/**
 * 전국박물관미술관정보표준데이터의 행을 가공한 값({@link SourceItem})으로 바꾼다.
 *
 * 문제: 이 원천에는 행마다 고정된 ID가 없고, 같은 시설이 기준일만 다른 여러 행으로 온다(대구교육박물관 3행).
 * 흐름: 행 → {@link #key}(이름·주소·운영기관)로 같은 시설끼리 묶음 → 그 시설의 원문 전부 → {@link #toItem} → 값 하나.
 *       저장된 원문 전부를 매번 다시 보므로 '기존 값'을 따로 받지 않는다. DB를 건드리지 않는 순수 함수다.
 * 선택: 기준일(referenceDate)이 최근인 행부터 보고 처음 나오는 채워진 값을 쓴다. 그래서 빈 값이 온 새 행이 전에 받은 값을 지우지 않는다.
 *       관람료는 어른 요금(adultChrge)만 금액으로 읽는다. "0"은 무료, 빈 값은 미확인이다.
 *       기준일이 같은 행끼리 관람료가 다르면 고르지 않고 충돌로 둔다.
 */
public final class MuseumMapper {

	public static final String SOURCE = "MUSEUM_STD";
	/** 요청 주소의 마지막 마디. source_call과 source_record의 operation 칸에 그대로 쓴다. */
	public static final String OPERATION = "tn_pubr_public_museum_artgr_info_api";

	private MuseumMapper() {
	}

	/** 같은 시설을 가리키는 열쇠. source_item의 source_id가 된다. */
	public static String key(JsonNode row) {
		return Identity.museumKey(text(row, "fcltyNm"), text(row, "rdnmadr"), text(row, "lnmadr"), text(row, "operInstitutionNm"),
				row.toString());
	}

	/**
	 * @param sourceId {@link #key}로 만든 열쇠
	 * @param rows 그 시설의 원문 전부(받은 순서)
	 */
	public static SourceItem toItem(String sourceId, List<JsonNode> rows) {
		// 기준일이 최근인 행이 앞에 오게 한다. 기준일이 같으면 나중에 받은 행이 앞이다.
		List<JsonNode> latestFirst = new ArrayList<>(rows.reversed());
		latestFirst.sort(Comparator.comparing(MuseumMapper::reference, Comparator.nullsFirst(Comparator.naturalOrder())).reversed());

		BigDecimal longitude = null;
		BigDecimal latitude = null;
		for (JsonNode row : latestFirst) {
			BigDecimal x = TourApiMapper.coordinate(text(row, "longitude"), 124, 132);
			BigDecimal y = TourApiMapper.coordinate(text(row, "latitude"), 33, 39);
			// 경도와 위도는 한 쌍이다. 하나만 있으면 쓰지 않는다.
			if (x != null && y != null) {
				longitude = x;
				latitude = y;
				break;
			}
		}

		List<FeeClaim> claims = rows.stream().map(row -> new FeeClaim(SOURCE, reference(row), text(row, "adultChrge"))).toList();
		Fee fee = Fees.resolve(Fee.UNKNOWN, claims);

		String roadAddress = first(latestFirst, "rdnmadr");
		LocalDate reference = latestFirst.stream().map(MuseumMapper::reference).filter(r -> r != null).findFirst().orElse(null);
		return new SourceItem(sourceId, null, null, null, null, Kind.MUSEUM, first(latestFirst, "fcltyNm"),
				roadAddress != null ? roadAddress : first(latestFirst, "lnmadr"), null, null, null, longitude, latitude,
				first(latestFirst, "operPhoneNumber"), null, null, null, false, first(latestFirst, "adultChrge"), fee.amount(),
				fee.status(), fee.conflict(), reference == null ? null : reference.atStartOfDay());
	}

	static LocalDate reference(JsonNode row) {
		return Dates.parse(text(row, "referenceDate")).orElse(null);
	}

	/** 앞에서부터 보고 처음 나오는 채워진 값. 모두 비었으면 null. */
	private static String first(List<JsonNode> rows, String field) {
		for (JsonNode row : rows) {
			String value = text(row, field);
			if (value != null && !value.isBlank()) {
				return value.trim();
			}
		}
		return null;
	}

	static String text(JsonNode node, String field) {
		return TourApiResponse.text(node, field);
	}

}
