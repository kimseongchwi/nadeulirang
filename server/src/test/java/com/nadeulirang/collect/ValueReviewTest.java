package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Fees.FeeStatus;
import com.nadeulirang.collect.PlaceSummary.Entry;
import com.nadeulirang.collect.ValueReview.Choice;
import com.nadeulirang.collect.ValueReview.Claim;
import com.nadeulirang.collect.ValueReview.Field;

/** 원천끼리 다른 값을 확인해 정한 기록을 쓰는 규칙(docs/data.md '다른 값을 확인해 정하기'). */
class ValueReviewTest {

	private static final List<Choice> CHOICES = ValueReview.parse(List.of("# 설명", "항목\t맞는 원천\tsource_id\t맞는 값\t다른 값\t이름",
			"요금\tTOURAPI\t1\t성인 5,000원 ※ 무료 - 청소년\t10000\t비움박물관", "주소\tMUSEUM_STD\ta|b\t가로 63\t가로 66 || 가로 1\t복천박물관"));

	private static Entry entry(String source, String id, String address, String fee) {
		Fees.Fee parsed = Fees.parse(fee);
		return new Entry(source, new SourceItem(id, null, null, null, null, Kind.MUSEUM, "가", address, null, null, null,
				new BigDecimal(source.equals("TOURAPI") ? "127.1" : "127.2"), new BigDecimal("37.0"), null, null, null, null, false, fee, parsed.amount(),
				parsed.status(), false, null), false);
	}

	private static PlaceSummary card(Entry... entries) {
		return PlaceSummary.of(ValueReview.apply(List.of(entries), CHOICES));
	}

	@Test
	void 맞는_원천의_요금만_남고_충돌이_사라진다() {
		// 파일에는 한 줄로 적어서 줄바꿈과 띄어쓰기는 견주지 않는다.
		PlaceSummary card = card(entry("TOURAPI", "1", "가로 1", "성인 5,000원\n※ 무료 - 청소년"), entry("MUSEUM_STD", "x", "가로 1", "10000"));
		assertThat(card.feeConflict()).isFalse();
		// 남은 것이 문장이면 금액을 짐작하지 않는다.
		assertThat(card.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
	}

	@Test
	void 맞는_주소를_쓰면_좌표도_그_원천의_것이다() {
		PlaceSummary card = card(entry("TOURAPI", "9", "가로 66", null), entry("MUSEUM_STD", "a|b", "가로 63", null));
		assertThat(card.addressConflict()).isFalse();
		assertThat(card.addr1()).isEqualTo("가로 63");
		assertThat(card.longitude()).isEqualByComparingTo("127.2");
	}

	@Test
	void 어느_쪽이든_값이_바뀌면_다시_충돌이다() {
		assertThat(card(entry("TOURAPI", "1", "가로 1", "성인 6,000원"), entry("MUSEUM_STD", "x", "가로 1", "10000")).feeConflict()).isTrue();
		assertThat(card(entry("TOURAPI", "1", "가로 1", "성인 5,000원※ 무료 - 청소년"), entry("MUSEUM_STD", "x", "가로 1", "7000")).feeConflict()).isTrue();
		// 다른 곳에는 쓰지 않는다.
		assertThat(card(entry("TOURAPI", "2", "가로 1", "성인 5,000원※ 무료 - 청소년"), entry("MUSEUM_STD", "x", "가로 1", "10000")).feeConflict()).isTrue();
	}

	@Test
	void 고른_원천과_값이_같은_다른_원천은_그대로_둔다() {
		assertThat(ValueReview.rejected(List.of(new Claim("TOURAPI", "9", "가로 66", null, null), new Claim("MUSEUM_STD", "a|b", "가로 63", null, null),
				new Claim("MUSEUM_STD", "c", "가로  63", null, null)), CHOICES)).containsExactly(java.util.Set.of(Field.ADDRESS), java.util.Set.of(), java.util.Set.of());
	}

	@Test
	void 검토_파일은_모두_읽힌다() throws Exception {
		// 항목 이름을 잘못 적거나 칸이 모자라면 조용히 빠지므로 여기서 잡는다.
		List<String> lines = new String(getClass().getResourceAsStream("/links/values.tsv").readAllBytes(), StandardCharsets.UTF_8).lines()
				.filter(line -> !line.isBlank() && !line.startsWith("#") && !line.startsWith("항목\t")).toList();
		assertThat(ValueReview.parse(lines)).hasSameSizeAs(lines).allMatch(c -> c.value() != null && !c.others().isEmpty());
	}

}
