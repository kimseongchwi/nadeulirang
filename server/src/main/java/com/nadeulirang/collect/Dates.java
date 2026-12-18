package com.nadeulirang.collect;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.List;
import java.util.Optional;

/**
 * 날짜 규칙(docs/data.md '날짜').
 *
 * 문제: 원천은 날짜를 글자로 주고, 달력에 없는 날이나 시작이 끝보다 늦은 값도 온다. 원천마다 날짜가 다를 수도 있다.
 * 흐름: 글자 → {@link #parse} → 같은 행의 시작·끝을 {@link #pair}로 묶음 → 여러 쌍을 {@link #resolve}로 하나의 일정으로.
 * 선택: 서로 다른 쌍이 둘 이상이면 하나를 고르지 않고 '미확인'으로 둔다. 날짜가 빠진 응답은 기존 일정을 지우지 않는다.
 */
public final class Dates {

	// STRICT라서 2월 30일 같은 날을 다음 달로 넘기지 않고 거부한다. 'uuuu'는 STRICT에서 연도를 뜻한다.
	private static final DateTimeFormatter COMPACT = DateTimeFormatter.ofPattern("uuuuMMdd").withResolverStyle(ResolverStyle.STRICT);
	private static final DateTimeFormatter DASHED = DateTimeFormatter.ofPattern("uuuu-MM-dd").withResolverStyle(ResolverStyle.STRICT);

	private Dates() {
	}

	/** 시작일과 종료일. 둘 다 유효하고 시작 ≤ 끝이다. */
	public record Pair(LocalDate start, LocalDate end) {
	}

	/** 가공한 일정. 날짜가 없으면 미확인이고, conflict는 서로 다른 날짜 쌍이 있었다는 뜻이다. */
	public record Schedule(LocalDate start, LocalDate end, boolean conflict) {
		public static final Schedule UNKNOWN = new Schedule(null, null, false);
	}

	public static Optional<LocalDate> parse(String text) {
		if (text == null) {
			return Optional.empty();
		}
		String value = text.trim();
		DateTimeFormatter format = value.length() == 8 ? COMPACT : DASHED;
		try {
			return Optional.of(LocalDate.parse(value, format));
		}
		catch (DateTimeParseException e) {
			return Optional.empty();
		}
	}

	public static Optional<Pair> pair(String start, String end) {
		Optional<LocalDate> s = parse(start);
		Optional<LocalDate> e = parse(end);
		if (s.isEmpty() || e.isEmpty() || s.get().isAfter(e.get())) {
			return Optional.empty();
		}
		return Optional.of(new Pair(s.get(), e.get()));
	}

	/**
	 * @param existing 지금 저장된 일정
	 * @param claims 원문 행마다 하나씩 나온 날짜 쌍(없으면 빈 값)
	 */
	public static Schedule resolve(Schedule existing, List<Optional<Pair>> claims) {
		List<Pair> distinct = claims.stream().flatMap(Optional::stream).distinct().toList();
		if (distinct.isEmpty()) {
			return existing;
		}
		if (distinct.size() > 1) {
			return new Schedule(null, null, true);
		}
		return new Schedule(distinct.get(0).start(), distinct.get(0).end(), false);
	}

}
