package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import tools.jackson.databind.JsonNode;

/**
 * 표준데이터 두 원천(박물관·축제)이 함께 쓰는 행 읽기. 두 원천 모두 한 대상이 기준일만 다른 여러 행으로 올 수 있다.
 *
 * 선택: 기준일(referenceDate)이 최근인 행부터 보고 처음 나오는 채워진 값을 쓴다.
 *       그래서 빈 값이 온 새 행이 전에 받은 값을 지우지 않고, 오래된 기준일의 행이 최신 값을 덮지 않는다.
 */
final class StandardRows {

	private StandardRows() {
	}

	/** 기준일이 최근인 행이 앞에 오게 한다. 기준일이 같으면 나중에 받은 행이 앞이다. */
	static List<JsonNode> latestFirst(List<JsonNode> rows) {
		List<JsonNode> sorted = new ArrayList<>(rows.reversed());
		sorted.sort(Comparator.comparing(StandardRows::reference, Comparator.nullsFirst(Comparator.naturalOrder())).reversed());
		return sorted;
	}

	static LocalDate reference(JsonNode row) {
		return Dates.parse(text(row, "referenceDate")).orElse(null);
	}

	/** 가장 최근 기준일(없으면 null). */
	static LocalDate latestReference(List<JsonNode> latestFirst) {
		return latestFirst.stream().map(StandardRows::reference).filter(r -> r != null).findFirst().orElse(null);
	}

	/** 앞에서부터 보고 처음 나오는 채워진 값. 모두 비었으면 null. */
	static String first(List<JsonNode> rows, String field) {
		for (JsonNode row : rows) {
			String value = text(row, field);
			if (value != null && !value.isBlank()) {
				return value.trim();
			}
		}
		return null;
	}

	/** 앞에서부터 보고 처음 나오는 쓸 수 있는 좌표 쌍 {경도, 위도}. 없으면 {null, null}. 경도와 위도는 한 쌍이라 하나만 있으면 쓰지 않는다. */
	static BigDecimal[] coordinates(List<JsonNode> rows) {
		for (JsonNode row : rows) {
			BigDecimal x = TourApiMapper.coordinate(text(row, "longitude"), 124, 132);
			BigDecimal y = TourApiMapper.coordinate(text(row, "latitude"), 33, 39);
			if (x != null && y != null) {
				return new BigDecimal[] { x, y };
			}
		}
		return new BigDecimal[] { null, null };
	}

	static String text(JsonNode node, String field) {
		return TourApiResponse.text(node, field);
	}

}
