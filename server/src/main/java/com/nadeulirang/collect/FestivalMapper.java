package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import com.nadeulirang.collect.Dates.Pair;
import com.nadeulirang.collect.Dates.Schedule;
import com.nadeulirang.collect.Fees.FeeStatus;

import tools.jackson.databind.JsonNode;

/**
 * 전국문화축제표준데이터의 행을 가공한 값({@link SourceItem})으로 바꾼다.
 *
 * 문제: 행마다 고정된 ID가 없고, 같은 축제가 해마다 새 행으로 온다. 요금 필드는 아예 없다.
 * 흐름: 행 → {@link #key}(이름·주소·주관기관·시작일·종료일·장소)로 같은 회차끼리 묶음 → 그 회차의 원문 전부 → {@link #toItem}.
 * 선택: 시작일·종료일이 열쇠에 들어가므로 해가 바뀌면 다른 대상(회차)이다. 요금은 무료가 아니라 미확인으로 둔다.
 *       기준일(referenceDate)은 자료를 고친 날일 뿐이라, 기준일을 보고 개최 기간을 올해로 옮기지 않는다.
 */
public final class FestivalMapper {

	public static final String SOURCE = "FESTIVAL_STD";
	/** 요청 주소의 마지막 마디. source_call과 source_record의 operation 칸에 그대로 쓴다. */
	public static final String OPERATION = "tn_pubr_public_cltur_fstvl_api";

	private FestivalMapper() {
	}

	/** 같은 회차를 가리키는 열쇠. source_item의 source_id가 된다. */
	public static String key(JsonNode row) {
		return Identity.festivalKey(text(row, "fstvlNm"), text(row, "rdnmadr"), text(row, "lnmadr"), text(row, "mnnstNm"),
				text(row, "fstvlStartDate"), text(row, "fstvlEndDate"), text(row, "opar"), row.toString());
	}

	/** 이미 끝난 회차인가. 종료일을 읽을 수 없으면 끝났다고 보지 않는다. */
	public static boolean ended(JsonNode row, LocalDate today) {
		return Dates.parse(text(row, "fstvlEndDate")).map(end -> end.isBefore(today)).orElse(false);
	}

	/**
	 * @param sourceId {@link #key}로 만든 열쇠
	 * @param rows 그 회차의 원문 전부(받은 순서)
	 */
	public static SourceItem toItem(String sourceId, List<JsonNode> rows) {
		List<JsonNode> latestFirst = StandardRows.latestFirst(rows);
		BigDecimal[] coordinates = StandardRows.coordinates(latestFirst);
		// 시작일과 종료일은 같은 행의 쌍으로만 쓴다. 행마다 쌍이 다르면 미확인이다.
		List<Optional<Pair>> pairs = rows.stream().map(row -> Dates.pair(text(row, "fstvlStartDate"), text(row, "fstvlEndDate"))).toList();
		Schedule schedule = Dates.resolve(Schedule.UNKNOWN, pairs);
		String roadAddress = StandardRows.first(latestFirst, "rdnmadr");
		LocalDate reference = StandardRows.latestReference(latestFirst);
		return new SourceItem(sourceId, null, null, null, null, Kind.FESTIVAL, StandardRows.first(latestFirst, "fstvlNm"),
				roadAddress != null ? roadAddress : StandardRows.first(latestFirst, "lnmadr"), null, null, null, coordinates[0],
				coordinates[1], StandardRows.first(latestFirst, "phoneNumber"), null, schedule.start(), schedule.end(),
				schedule.conflict(), null, null, FeeStatus.UNKNOWN, false, reference == null ? null : reference.atStartOfDay());
	}

	private static String text(JsonNode node, String field) {
		return TourApiResponse.text(node, field);
	}

}
