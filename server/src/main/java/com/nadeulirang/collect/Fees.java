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
 * 선택: 금액 하나만 적힌 값("3000", "2,000원")과 글자가 정확히 '무료'·'유료'인 값만 인정한다. 빈 값은 무료가 아니라 미확인이다.
 *       뜻이 서로 다른 값이 있으면 고르지 않고 충돌로 둔다. 문장은 해석하지 않되, 다른 원천의 금액이 그 문장 안에 그대로 있으면 다르다고 하지 않는다.
 */
public final class Fees {

	/** 금액 하나만 적힌 값. 천 단위 쉼표와 끝의 '원'만 받는다("2,000원"). 다른 말이 붙으면 아니다("성인 1,000원", "2,000원~"). */
	private static final Pattern AMOUNT = Pattern.compile("^([0-9]{1,3}(,[0-9]{3})+|[0-9]{1,9})(\\.[0-9]{1,2})?\\s*원?$");
	/** 문장 안의 금액 표기("3,000원", "500 원"). */
	private static final Pattern PRICED = Pattern.compile("[0-9]\\s*원");
	/** 무료라고 하면서 돈이 드는 경우를 덧붙인 말. */
	private static final Pattern CAVEAT = Pattern.compile("유료|별도|요금|관람료|입장료|체험료");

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
		// 글자가 정확히 '유료' 하나면 유료이고 금액은 모른다(2026-12-23 결정).
		if (raw != null && raw.trim().equals("유료")) {
			return new Fee(FeeStatus.PAID, null, false);
		}
		if (raw == null || !AMOUNT.matcher(raw.trim()).matches()) {
			return Fee.UNKNOWN;
		}
		BigDecimal amount = new BigDecimal(raw.replaceAll("[,원\\s]", ""));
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
		if (values.size() == 1 || same) {
			return first;
		}
		// 금액을 말한 값이 한 가지뿐이고 나머지 문장이 모두 그 금액과 같은 말을 하면 그 금액이다(2026-12-23 결정).
		List<BigDecimal> amounts = values.stream().map(Fees::parse).map(Fee::amount).filter(a -> a != null).map(BigDecimal::stripTrailingZeros)
				.distinct().toList();
		if (amounts.size() == 1 && values.stream().filter(v -> parse(v).amount() == null).allMatch(v -> agrees(v, amounts.get(0)))) {
			return values.stream().map(Fees::parse).filter(fee -> fee.amount() != null).findFirst().orElseThrow();
		}
		// 한쪽은 0원, 다른 쪽은 '무료'로 시작하되 돈이 드는 경우를 덧붙인 문장("무료※ 단, 유료 특별 전시 제외"):
		// 서로 다른 말이 아니니 충돌은 아니고, 무료라고 단정할 수도 없으니 미확인이다(2026-12-23 결정). 문장은 상세에서 그대로 보인다.
		if (amounts.size() == 1 && amounts.get(0).signum() == 0 && values.stream().filter(v -> parse(v).amount() == null)
				.allMatch(v -> v.trim().startsWith("무료") && !PRICED.matcher(v.replace(",", "")).find())) {
			return Fee.UNKNOWN;
		}
		return new Fee(FeeStatus.UNKNOWN, null, true);
	}

	/**
	 * 읽지 못한 문장이 금액과 같은 말을 하는가. 문장을 해석하지 않고 글자만 본다.
	 * 유료 금액: 문장 안에 그 금액이 '원'과 함께 그대로 있거나("일반 3,000원"), 글자가 '유료'뿐이다. 13,000원은 3,000원이 아니다.
	 * 0원: 문장에 '무료'가 있고 금액 표기도, 돈이 든다는 말('유료'·'별도'·'요금'·'관람료'·'입장료')도 없다("무료 전시").
	 *      "무료(일부 체험 유료)", "무료 ※ 체험료는 별도"는 같은 말로 보지 않는다.
	 */
	private static boolean agrees(String sentence, BigDecimal amount) {
		String text = sentence.replace(",", "");
		if (amount.signum() == 0) {
			return text.contains("무료") && !CAVEAT.matcher(text).find() && !PRICED.matcher(text).find();
		}
		return text.trim().equals("유료")
				|| Pattern.compile("(^|[^0-9.])" + amount.toPlainString() + "\\s*원").matcher(text).find();
	}

}
