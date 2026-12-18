package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.nadeulirang.collect.Dates.Pair;
import com.nadeulirang.collect.Dates.Schedule;
import com.nadeulirang.collect.Fees.Fee;
import com.nadeulirang.collect.Fees.FeeClaim;

import tools.jackson.databind.JsonNode;

/**
 * TourAPI 원문(목록 행, 소개)을 가공한 값({@link SourceItem})으로 바꾼다.
 *
 * 문제: 응답은 실패하기도 하고, 값이 빠져 오기도 하고, 예전 내용이 다시 오기도 한다. 그때마다 저장된 값을 덮으면 멀쩡한 정보가 사라진다.
 * 흐름: (기존 값, 가장 최근 목록 행, 가장 최근 소개) → 새 값. DB를 건드리지 않는 순수 함수라서 테스트하기 쉽다.
 * 선택: 새 값이 비어 있으면 기존 값을 둔다. 원천 수정 시각이 더 오래된 목록 행은 쓰지 않는다. 요금 문장은 금액으로 바꾸지 않는다.
 */
public final class TourApiMapper {

	public static final String SOURCE = "TOURAPI";

	private static final DateTimeFormatter MODIFIED = DateTimeFormatter.ofPattern("uuuuMMddHHmmss");

	private TourApiMapper() {
	}

	/**
	 * @param existing 지금 저장된 값(처음이면 null)
	 * @param listRow 목록 행(없으면 null)
	 * @param intro detailIntro2의 행(없거나 0건이면 null)
	 */
	public static SourceItem toItem(SourceItem existing, JsonNode listRow, JsonNode intro) {
		SourceItem e = existing;
		LocalDateTime modified = listRow == null ? null : modified(text(listRow, "modifiedtime"));
		// 나중에 받았더라도 원천 수정 시각이 더 오래된 행은 최신 값을 덮지 않는다.
		boolean stale = e != null && e.sourceModified() != null && modified != null && modified.isBefore(e.sourceModified());
		JsonNode row = stale ? null : listRow;

		String sourceId = keep(row, "contentid", e == null ? null : e.sourceId());
		String contentTypeId = keep(row, "contenttypeid", e == null ? null : e.contentTypeId());
		String lcls1 = keep(row, "lclsSystm1", e == null ? null : e.lcls1());
		String lcls2 = keep(row, "lclsSystm2", e == null ? null : e.lcls2());
		String lcls3 = keep(row, "lclsSystm3", e == null ? null : e.lcls3());

		BigDecimal longitude = e == null ? null : e.longitude();
		BigDecimal latitude = e == null ? null : e.latitude();
		if (row != null) {
			BigDecimal x = coordinate(text(row, "mapx"), 124, 132);
			BigDecimal y = coordinate(text(row, "mapy"), 33, 39);
			// 경도와 위도는 한 쌍이다. 하나만 있으면 쓰지 않는다.
			if (x != null && y != null) {
				longitude = x;
				latitude = y;
			}
		}

		String imageUrl = e == null ? null : e.imageUrl();
		if (row != null) {
			imageUrl = Photos.merge(imageUrl, text(row, "firstimage"), text(row, "cpyrhtDivCd"));
		}

		// 일정: 목록 행의 쌍과 소개의 쌍을 함께 본다. 둘이 다르면 미확인이다.
		List<Optional<Pair>> pairs = new ArrayList<>();
		if (row != null) {
			pairs.add(Dates.pair(text(row, "eventstartdate"), text(row, "eventenddate")));
		}
		if (intro != null) {
			pairs.add(Dates.pair(text(intro, "eventstartdate"), text(intro, "eventenddate")));
		}
		if (row == null && e != null && e.startDate() != null) {
			// 이번에 목록 행이 없으면, 저장된 일정을 목록이 말한 값으로 놓고 소개와 견준다.
			pairs.add(Optional.of(new Pair(e.startDate(), e.endDate())));
		}
		Schedule schedule = Dates.resolve(
				e == null ? Schedule.UNKNOWN : new Schedule(e.startDate(), e.endDate(), e.scheduleConflict()), pairs);

		// 요금: 타입 14는 usefee, 타입 15는 usetimefestival(이름과 달리 축제 요금). 문장은 금액으로 바꾸지 않고 원문으로 둔다.
		Fee fee = e == null ? Fee.UNKNOWN : new Fee(e.feeStatus(), e.feeAmount(), e.feeConflict());
		String feeText = e == null ? null : e.feeText();
		if (intro != null) {
			LocalDateTime reference = modified != null ? modified : e == null ? null : e.sourceModified();
			List<FeeClaim> claims = new ArrayList<>();
			for (String field : new String[] { "usefee", "usetimefestival" }) {
				String raw = text(intro, field);
				claims.add(new FeeClaim(SOURCE, reference == null ? null : reference.toLocalDate(), raw));
				if (raw != null && !raw.isBlank()) {
					feeText = raw.trim();
				}
			}
			fee = Fees.resolve(fee, claims);
		}

		LocalDateTime sourceModified = stale || modified == null ? (e == null ? null : e.sourceModified()) : modified;
		return new SourceItem(sourceId, contentTypeId, lcls1, lcls2, lcls3,
				Kind.of(contentTypeId, lcls1, lcls2, lcls3).orElse(null), keep(row, "title", e == null ? null : e.title()),
				keep(row, "addr1", e == null ? null : e.addr1()), keep(row, "addr2", e == null ? null : e.addr2()),
				keep(row, "lDongRegnCd", e == null ? null : e.sidoCode()), keep(row, "lDongSignguCd", e == null ? null : e.sigunguCode()),
				longitude, latitude, keep(row, "tel", e == null ? null : e.tel()), imageUrl, schedule.start(), schedule.end(),
				schedule.conflict(), feeText, fee.amount(), fee.status(), fee.conflict(), sourceModified);
	}

	/** 새 값이 있으면 새 값, 비었으면 기존 값. */
	private static String keep(JsonNode row, String field, String existing) {
		String value = row == null ? null : text(row, field);
		return value == null || value.isBlank() ? existing : value.trim();
	}

	static String text(JsonNode node, String field) {
		return TourApiResponse.text(node, field);
	}

	/** modifiedtime은 14자리(yyyyMMddHHmmss)다. 모양이 다르면 모르는 것으로 둔다. */
	static LocalDateTime modified(String text) {
		try {
			return text == null ? null : LocalDateTime.parse(text.trim(), MODIFIED);
		}
		catch (DateTimeParseException e) {
			return null;
		}
	}

	/**
	 * 좌표 글자를 숫자로. 우리나라를 감싸는 범위(경도 124~132, 위도 33~39) 밖이면 잘못 들어간 값으로 보고 쓰지 않는다.
	 * 0도 범위 밖이라 함께 걸러진다. 좌표가 없는 곳은 '내 주변'에만 안 나오고 지역으로 찾을 때는 나온다.
	 */
	private static BigDecimal coordinate(String text, int min, int max) {
		if (text == null || !text.trim().matches("[0-9]{1,3}(\\.[0-9]{1,20})?")) {
			return null;
		}
		// 원천은 소수 10~17자리를 준다. 10자리(약 0.01mm)면 충분하므로 DB 열에 맞춰 반올림한다.
		BigDecimal value = new BigDecimal(text.trim()).setScale(10, RoundingMode.HALF_UP);
		if (value.compareTo(BigDecimal.valueOf(min)) < 0 || value.compareTo(BigDecimal.valueOf(max)) > 0) {
			return null;
		}
		return value;
	}

}
