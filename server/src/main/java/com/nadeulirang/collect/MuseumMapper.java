package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.time.LocalDate;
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
 * 선택: 기준일(referenceDate)이 최근인 행부터 보고 처음 나오는 채워진 값을 쓴다({@link StandardRows}).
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
		List<JsonNode> latestFirst = StandardRows.latestFirst(rows);
		BigDecimal[] coordinates = StandardRows.coordinates(latestFirst);

		List<FeeClaim> claims = rows.stream().map(row -> new FeeClaim(SOURCE, StandardRows.reference(row), text(row, "adultChrge")))
				.toList();
		Fee fee = Fees.resolve(Fee.UNKNOWN, claims);

		String roadAddress = StandardRows.first(latestFirst, "rdnmadr");
		LocalDate reference = StandardRows.latestReference(latestFirst);
		return new SourceItem(sourceId, null, null, null, null, Kind.MUSEUM, StandardRows.first(latestFirst, "fcltyNm"),
				roadAddress != null ? roadAddress : StandardRows.first(latestFirst, "lnmadr"), null, null, null, coordinates[0],
				coordinates[1], StandardRows.first(latestFirst, "operPhoneNumber"), null, null, null, false,
				StandardRows.first(latestFirst, "adultChrge"), fee.amount(), fee.status(), fee.conflict(),
				reference == null ? null : reference.atStartOfDay());
	}

	private static String text(JsonNode node, String field) {
		return TourApiResponse.text(node, field);
	}

}
