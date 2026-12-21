package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 요금 상태 규칙(docs/data.md '요금 상태', '최신 값 고르기').
 *
 * 문제: 요금 칸에는 "3000"도, "군민 무료"도, "셔틀버스 3,000원"도 온다. 잘못 읽으면 유료를 무료로 보여 주게 된다.
 * 선택: 숫자만 있는 값과, 글자가 정확히 '무료'인 값만 인정한다. 빈 값은 무료가 아니라 미확인이다. 뜻이 서로 다른 값이 있으면 고르지 않고 충돌로 둔다.
 */
public final class Fees {

	private static final Pattern AMOUNT = Pattern.compile("^[0-9]{1,9}(\\.[0-9]{1,2})?$");

	/** 이 금액 이상은 원천이 값을 잘못 넣은 것으로 보고 금액으로 읽지 않는다(2026-12-21, 실측 최고 관람료 35,000원, 신안군 1000020). */
	public static final BigDecimal IMPLAUSIBLE = new BigDecimal("100000");

	private Fees() {
	}

	public enum FeeStatus {
		FREE, PAID, UNKNOWN
	}

	/** 가공한 요금. amount는 일반 성인 입장료이고, conflict는 서로 다른 값이 있었다는 뜻이다. */
	public record Fee(FeeStatus status, BigDecimal amount, boolean conflict) {
		public static final Fee UNKNOWN = new Fee(FeeStatus.UNKNOWN, null, false);
	}

	/** 어느 원천이, 어느 기준일에, 무엇이라고 했는지. raw는 원문 그대로다. */
	public record FeeClaim(String source, LocalDate reference, String raw) {
	}

	public static Fee parse(String raw) {
		// 글자가 정확히 '무료' 하나면 무료다(2026-12-20 결정). '군민 무료', '무료 전시'처럼 다른 말이 붙으면 아니다.
		if (raw != null && raw.trim().equals("무료")) {
			return new Fee(FeeStatus.FREE, BigDecimal.ZERO, false);
		}
		if (raw == null || !AMOUNT.matcher(raw.trim()).matches()) {
			return Fee.UNKNOWN;
		}
		BigDecimal amount = new BigDecimal(raw.trim());
		if (amount.compareTo(IMPLAUSIBLE) >= 0) {
			return Fee.UNKNOWN;
		}
		return new Fee(amount.signum() == 0 ? FeeStatus.FREE : FeeStatus.PAID, amount, false);
	}

	/**
	 * 흐름: ① 빈 값은 버린다(빈 응답이 기존 요금을 지우지 않게) ② 원천마다 기준일이 가장 최근인 값만 남긴다
	 * ③ 남은 값이 서로 다르면 충돌, 하나면 그 값을 읽는다.
	 */
	public static Fee resolve(Fee existing, List<FeeClaim> claims) {
		Map<String, LocalDate> latest = new HashMap<>();
		List<FeeClaim> filled = new ArrayList<>();
		for (FeeClaim claim : claims) {
			if (claim.raw() == null || claim.raw().isBlank()) {
				continue;
			}
			filled.add(claim);
			LocalDate reference = claim.reference() == null ? LocalDate.MIN : claim.reference();
			latest.merge(claim.source(), reference, (a, b) -> a.isAfter(b) ? a : b);
		}
		List<String> values = filled.stream()
				.filter(c -> (c.reference() == null ? LocalDate.MIN : c.reference()).equals(latest.get(c.source())))
				.map(c -> c.raw().trim()).distinct().toList();
		if (values.isEmpty()) {
			return existing;
		}
		Fee first = parse(values.get(0));
		// 글자는 달라도 뜻이 같은 값('무료'와 '0', '3000'과 '3000.00')은 충돌이 아니다. 하나라도 읽지 못하는 문장이면 견줄 수 없으니 충돌이다.
		boolean same = values.stream().map(Fees::parse)
				.allMatch(fee -> fee.amount() != null && first.amount() != null && fee.amount().compareTo(first.amount()) == 0);
		if (values.size() > 1 && !same) {
			return new Fee(FeeStatus.UNKNOWN, null, true);
		}
		return first;
	}

}
