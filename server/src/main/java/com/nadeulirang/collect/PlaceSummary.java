package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;

import com.nadeulirang.collect.Fees.FeeStatus;
import com.nadeulirang.collect.Links.Conflict;
import com.nadeulirang.collect.Links.Member;

/**
 * 우리 대상(place) 한 곳을 목록 카드 한 장으로 줄인 값(docs/data.md '우리 대상 한 줄로 줄이기'). place 테이블의 한 행이다.
 *
 * 문제: 한 곳에 원천이 둘 이상 묶여 있으면 값이 원천마다 따로 있다. 목록은 한 곳을 한 줄로 보여 주고, 조건으로 걸러야 한다.
 * 흐름: 그 place에 묶인 원천별 값 전부 → 카드 한 장. 수집이나 잇기가 끝날 때마다 다시 만든다(조회 때는 이 값만 읽는다).
 * 선택: 이름·사진·좌표는 TourAPI 것을 대표로 쓰고, TourAPI에 없는 값은 다른 원천으로 채운다(2026-12-20 결정).
 *       요금·일정이 원천끼리 다르면 고르지 않고 미확인으로 두며 충돌로 표시한다. 주소는 대표 주소를 두되 충돌로 표시한다.
 *       원천별 값은 source_item에 그대로 남아 있어서, 상세에서는 출처와 함께 모두 보여 줄 수 있다.
 */
public record PlaceSummary(Kind kind, String title, String region, String addr1, boolean addressConflict, BigDecimal longitude,
		BigDecimal latitude, String tel, String imageUrl, LocalDate startDate, LocalDate endDate, boolean scheduleConflict,
		FeeStatus feeStatus, BigDecimal feeAmount, boolean feeConflict, boolean hidden) {

	/** 한 원천이 그 대상에 대해 말한 값과, 그 원천이 숨기라고 했는지. */
	public record Entry(String source, SourceItem item, boolean hidden) {
	}

	public static PlaceSummary of(List<Entry> entries) {
		// TourAPI를 앞에 둔다. 나머지는 받은 순서 그대로다.
		List<SourceItem> items = entries.stream().sorted(Comparator.comparing(e -> !e.source().equals(TourApiMapper.SOURCE)))
				.map(Entry::item).toList();
		List<Member> members = entries.stream().map(e -> new Member(e.source(), e.item())).toList();
		Conflict conflict = Links.conflict(members);

		// 경도와 위도는 한 원천의 쌍으로만 쓴다.
		SourceItem located = items.stream().filter(i -> i.longitude() != null && i.latitude() != null).findFirst().orElse(null);
		// 지역은 값을 준 첫 원천의 것을 쓴다.
		String region = items.stream().map(i -> Regions.of(i.sidoCode(), i.addr1())).filter(Objects::nonNull).findFirst().orElse(null);

		SourceItem dated = conflict.schedule() ? null
				: items.stream().filter(i -> i.startDate() != null && i.endDate() != null).findFirst().orElse(null);
		// 요금 글을 준 원천이 둘 이상이면 함께 견준 결과가 미확인일 때 어느 한쪽 값도 쓰지 않는다
		// (0원 + "무료※ 단, 유료 특별 전시 제외"는 충돌은 아니지만 무료로 단정하지 않는다).
		boolean undecided = items.stream().filter(i -> i.feeText() != null && !i.feeText().isBlank()).count() > 1
				&& Links.fee(members).status() == FeeStatus.UNKNOWN;
		// 금액까지 아는 원천을 먼저 쓴다('유료'라고만 한 원천은 금액이 없다).
		SourceItem priced = conflict.fee() || undecided ? null
				: items.stream().filter(i -> i.feeStatus() != FeeStatus.UNKNOWN)
						.min(java.util.Comparator.comparing(i -> i.feeAmount() == null)).orElse(null);

		return new PlaceSummary(first(items, SourceItem::kind), first(items, SourceItem::title), region, first(items, SourceItem::addr1),
				conflict.address(), located == null ? null : located.longitude(), located == null ? null : located.latitude(),
				first(items, SourceItem::tel), first(items, SourceItem::imageUrl), dated == null ? null : dated.startDate(),
				dated == null ? null : dated.endDate(), conflict.schedule(), priced == null ? FeeStatus.UNKNOWN : priced.feeStatus(),
				priced == null ? null : priced.feeAmount(), conflict.fee(), entries.stream().anyMatch(Entry::hidden));
	}

	/** 앞에서부터 보고 처음 나오는 채워진 값. */
	private static <T> T first(List<SourceItem> items, Function<SourceItem, T> field) {
		return items.stream().map(field).filter(Objects::nonNull).findFirst().orElse(null);
	}

}
