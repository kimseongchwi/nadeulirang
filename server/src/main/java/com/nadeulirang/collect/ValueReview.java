package com.nadeulirang.collect;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import com.nadeulirang.collect.Fees.FeeStatus;

/**
 * 원천끼리 다른 값을 공식 자료로 확인해 하나로 정한 기록(docs/data.md '다른 값을 확인해 정하기').
 *
 * 문제: 원천끼리 다르면 프로그램은 고르지 않고 충돌로 둔다. 공식 홈페이지에서 맞는 값을 확인했어도 그것을 적어 둘 곳이 없었다.
 * 흐름: 검토 파일(links/values.tsv)에 맞는 원천과 다른 값을 적는다 → 여기서 틀린 쪽 원천의 그 값만 비운다
 *       → 남은 값이 하나라 충돌이 사라진다. 카드(CollectStore)와 상세(PlaceQueries)가 같은 규칙을 쓴다.
 * 선택: 원문과 source_item은 고치지 않는다. 읽을 때만 비운다.
 *       적어 둔 값과 지금 값이 하나라도 다르면 그 줄을 쓰지 않는다. 원천이 값을 고쳤으면 다시 확인해야 해서 충돌로 돌아간다.
 */
public final class ValueReview {

	public enum Field {
		ADDRESS("주소"), FEE("요금"), SCHEDULE("일정");

		private final String label;

		Field(String label) {
			this.label = label;
		}
	}

	/** 검토 파일의 한 줄: 이 원천의 value가 맞고 others는 틀렸다. */
	public record Choice(Field field, String source, String sourceId, String value, Set<String> others) {
	}

	/** 한 곳에 묶인 원천 하나가 말한 값. 일정은 "2026-12-18~2026-12-31"이고, 주지 않은 값은 null이다. */
	public record Claim(String source, String sourceId, String address, String fee, String schedule) {

		public static Claim of(String source, SourceItem i) {
			return new Claim(source, i.sourceId(), i.addr1(), i.feeText(), i.startDate() == null || i.endDate() == null ? null : i.startDate() + "~" + i.endDate());
		}

		private String value(Field field) {
			return key(switch (field) {
				case ADDRESS -> address;
				case FEE -> fee;
				case SCHEDULE -> schedule;
			});
		}
	}

	/** 다른 값이 여럿이면 이 글자로 나눈다. */
	private static final String OR = "||";

	private static final List<Choice> CHOICES = read();

	private ValueReview() {
	}

	/** 탭으로 나눈 칸의 앞 다섯 칸(항목, 맞는 원천, 그 source_id, 맞는 값, 다른 값)만 쓴다. 항목이 아닌 줄(설명, 제목, 빈 줄)은 건너뛴다. */
	public static List<Choice> parse(List<String> lines) {
		List<Choice> choices = new ArrayList<>();
		for (String line : lines) {
			String[] cells = line.split("\t", -1);
			Field field = Arrays.stream(Field.values()).filter(f -> f.label.equals(cells[0].trim())).findFirst().orElse(null);
			if (field != null && cells.length >= 5) {
				choices.add(new Choice(field, cells[1].trim(), cells[2].trim(), key(cells[3]),
						Arrays.stream(cells[4].split(java.util.regex.Pattern.quote(OR))).map(ValueReview::key).filter(Objects::nonNull)
								.collect(Collectors.toSet())));
			}
		}
		return choices;
	}

	/** @return 원천마다(claims의 순서) 쓰지 않을 항목 */
	public static List<Set<Field>> rejected(List<Claim> claims) {
		return rejected(claims, CHOICES);
	}

	static List<Set<Field>> rejected(List<Claim> claims, List<Choice> choices) {
		List<Set<Field>> rejected = new ArrayList<>();
		claims.forEach(claim -> rejected.add(EnumSet.noneOf(Field.class)));
		if (claims.size() < 2) {
			return rejected;
		}
		rejectStopped(claims, rejected);
		for (Choice choice : choices) {
			Field field = choice.field();
			boolean here = claims.stream().anyMatch(c -> c.source().equals(choice.source()) && c.sourceId().equals(choice.sourceId())
					&& Objects.equals(c.value(field), choice.value()));
			boolean known = claims.stream().map(c -> c.value(field))
					.allMatch(v -> v == null || v.equals(choice.value()) || choice.others().contains(v));
			if (!here || !known) {
				continue;
			}
			for (int i = 0; i < claims.size(); i++) {
				String value = claims.get(i).value(field);
				if (value != null && !value.equals(choice.value())) {
					rejected.get(i).add(field);
				}
			}
		}
		return rejected;
	}

	/**
	 * 한눈에보는문화정보는 2026-12-29부터 더 받지 못해 값이 그날에 멈춰 있다. 같은 전시를 여는 기관이 직접 알린 값(전시정보)이 있으면
	 * 그 항목은 문화정보의 것을 쓰지 않는다. 전시가 연장돼도 옛 날짜 때문에 '출처마다 다름'이 되지 않게 하려는 것이다.
	 */
	private static void rejectStopped(List<Claim> claims, List<Set<Field>> rejected) {
		for (Field field : Field.values()) {
			if (claims.stream().noneMatch(c -> c.source().equals(KcisaMapper.SOURCE) && c.value(field) != null)) {
				continue;
			}
			for (int i = 0; i < claims.size(); i++) {
				if (claims.get(i).source().equals(CultureMapper.SOURCE) && claims.get(i).value(field) != null) {
					rejected.get(i).add(field);
				}
			}
		}
	}

	/** 카드로 줄이기 전에 틀린 값을 비운다. 주소가 틀렸으면 그 원천의 좌표도 쓰지 않는다. */
	static List<PlaceSummary.Entry> apply(List<PlaceSummary.Entry> entries) {
		return apply(entries, CHOICES);
	}

	static List<PlaceSummary.Entry> apply(List<PlaceSummary.Entry> entries, List<Choice> choices) {
		List<Set<Field>> rejected = rejected(entries.stream().map(e -> Claim.of(e.source(), e.item())).toList(), choices);
		List<PlaceSummary.Entry> kept = new ArrayList<>();
		for (int i = 0; i < entries.size(); i++) {
			PlaceSummary.Entry entry = entries.get(i);
			kept.add(rejected.get(i).isEmpty() ? entry : new PlaceSummary.Entry(entry.source(), without(entry.item(), rejected.get(i)), entry.hidden()));
		}
		return kept;
	}

	private static SourceItem without(SourceItem i, Set<Field> fields) {
		boolean address = fields.contains(Field.ADDRESS);
		boolean fee = fields.contains(Field.FEE);
		boolean schedule = fields.contains(Field.SCHEDULE);
		return new SourceItem(i.sourceId(), i.contentTypeId(), i.lcls1(), i.lcls2(), i.lcls3(), i.kind(), i.title(), address ? null : i.addr1(),
				address ? null : i.addr2(), i.sidoCode(), i.sigunguCode(), address ? null : i.longitude(), address ? null : i.latitude(), i.tel(),
				i.imageUrl(), schedule ? null : i.startDate(), schedule ? null : i.endDate(), !schedule && i.scheduleConflict(),
				fee ? null : i.feeText(), fee ? null : i.feeAmount(), fee ? FeeStatus.UNKNOWN : i.feeStatus(), !fee && i.feeConflict(),
				i.sourceModified());
	}

	/** 띄어쓰기와 줄바꿈은 견주지 않는다(파일에는 한 줄로 적는다). */
	private static String key(String text) {
		String key = text == null ? "" : text.replaceAll("\\s+", "");
		return key.isEmpty() ? null : key;
	}

	private static List<Choice> read() {
		try (InputStream in = ValueReview.class.getResourceAsStream("/links/values.tsv")) {
			return parse(new String(in.readAllBytes(), StandardCharsets.UTF_8).lines().toList());
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
