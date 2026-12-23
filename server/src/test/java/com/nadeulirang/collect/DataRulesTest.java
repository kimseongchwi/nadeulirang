package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Dates.Pair;
import com.nadeulirang.collect.Dates.Schedule;
import com.nadeulirang.collect.Fees.Fee;
import com.nadeulirang.collect.Fees.FeeClaim;
import com.nadeulirang.collect.Fees.FeeStatus;

/** docs/data.md 2장 '데이터 규칙'의 표를 그대로 옮긴 테스트. 표가 바뀌면 여기도 같이 바꾼다. */
class DataRulesTest {

	// ---- 종류 매핑 (1장 '종류 매핑') ----

	@Test
	void 종류는_검토한_코드만_정한다() {
		assertThat(Kind.of("15", "EV", "EV01", "EV010600")).contains(Kind.FESTIVAL);
		assertThat(Kind.of("15", "EV", "EV03", "EV030100")).contains(Kind.EXHIBITION);
		assertThat(Kind.of("15", "EV", "EV03", "EV030400")).contains(Kind.EVENT);
		assertThat(Kind.of("15", "EV", "EV02", "EV020100")).contains(Kind.EVENT);
		assertThat(Kind.of("14", "VE", "VE07", "VE070100")).contains(Kind.MUSEUM);
		assertThat(Kind.of("12", "HS", "HS01", "HS010100")).contains(Kind.CULTURAL_SITE);
	}

	@Test
	void 그_밖의_코드는_분류하지_않는다() {
		assertThat(Kind.of("14", "VE", "VE07", "VE070600")).isEmpty();
		assertThat(Kind.of("12", "NA", "NA01", "NA010100")).isEmpty();
		// 타입 12의 VE(문화관광)는 절반 가까이가 도시공원이라 문화관광지로 보지 않는다(2026-12-18 실측 2,994건).
		assertThat(Kind.of("12", "VE", "VE01", "VE010800")).isEmpty();
		assertThat(Kind.of("12", "VE", "VE03", "VE030500")).isEmpty();
		assertThat(Kind.of("14", "VE", "VE07", "VE070300")).isEmpty();
		assertThat(Kind.of("15", "", "", "")).isEmpty();
		assertThat(Kind.of(null, null, null, null)).isEmpty();
	}

	// ---- 날짜 ----

	@Test
	void 날짜는_두_형식을_받고_달력에_없는_날은_값이_없다() {
		assertThat(Dates.parse("20261003")).contains(LocalDate.of(2026, 10, 3));
		assertThat(Dates.parse("2026-10-03")).contains(LocalDate.of(2026, 10, 3));
		assertThat(Dates.parse("20260230")).isEmpty();
		assertThat(Dates.parse("")).isEmpty();
		assertThat(Dates.parse(null)).isEmpty();
		assertThat(Dates.parse("2026.10.03")).isEmpty();
	}

	@Test
	void 시작과_끝은_같은_행의_쌍이고_시작이_끝보다_늦으면_버린다() {
		assertThat(Dates.pair("20261001", "20261003")).contains(pair(1, 3));
		assertThat(Dates.pair("20261003", "20261001")).isEmpty();
		assertThat(Dates.pair("20261001", "")).isEmpty();
		assertThat(Dates.pair("20261001", "20260230")).isEmpty();
	}

	@Test
	void 유효한_쌍이_하나면_그것이_일정이다() {
		Schedule s = Dates.resolve(Schedule.UNKNOWN, List.of(Optional.of(pair(1, 3)), Optional.of(pair(1, 3))));
		assertThat(s).isEqualTo(new Schedule(day(1), day(3), false));
	}

	@Test
	void 서로_다른_쌍이_둘이면_일정은_미확인이다() {
		Schedule s = Dates.resolve(new Schedule(day(1), day(3), false),
				List.of(Optional.of(pair(1, 3)), Optional.of(pair(1, 5))));
		assertThat(s).isEqualTo(new Schedule(null, null, true));
	}

	@Test
	void 날짜가_빠진_새_응답은_기존_일정을_지우지_않는다() {
		Schedule existing = new Schedule(day(1), day(3), false);
		assertThat(Dates.resolve(existing, List.of(Optional.empty()))).isEqualTo(existing);
		assertThat(Dates.resolve(existing, List.of())).isEqualTo(existing);
	}

	// ---- 요금 상태 ----

	@Test
	void 요금은_금액만_적힌_값과_글자_무료_유료만_인정한다() {
		assertThat(Fees.parse("3000")).isEqualTo(new Fee(FeeStatus.PAID, new BigDecimal("3000"), false));
		assertThat(Fees.parse("0")).isEqualTo(new Fee(FeeStatus.FREE, new BigDecimal("0"), false));
		assertThat(Fees.parse("1500.50").status()).isEqualTo(FeeStatus.PAID);
		// 글자가 정확히 '무료' 하나일 때만 무료다(2026-12-20 결정). 앞뒤 공백은 본다.
		assertThat(Fees.parse("무료")).isEqualTo(new Fee(FeeStatus.FREE, BigDecimal.ZERO, false));
		assertThat(Fees.parse(" 무료 ")).isEqualTo(new Fee(FeeStatus.FREE, BigDecimal.ZERO, false));
		// 다른 말이 조금이라도 붙으면 무료로 보지 않는다.
		for (String raw : Arrays.asList("", null, "셔틀버스 3,000원", "성인 1,000원", "군민 무료", "무료 전시", "무료(김치체험학교 유료)",
				"무료 / ※ 경복궁 관람료 별도", "무료입장", "유료 3,000~5,000원", "미정", "1234567890", "3,00", "1,0000원", "2,000원~")) {
			assertThat(Fees.parse(raw)).as("입력 %s", raw).isEqualTo(Fee.UNKNOWN);
		}
		// 금액 하나만 적힌 글은 금액이다(2026-12-23 결정). 천 단위 쉼표와 끝의 '원'만 받는다. 한눈에보는문화정보 전시 "2,000원".
		for (String raw : Arrays.asList("2,000원", "2000원", "2,000", " 2,000 원 ")) {
			assertThat(Fees.parse(raw)).as("입력 %s", raw).isEqualTo(new Fee(FeeStatus.PAID, new BigDecimal("2000"), false));
		}
		assertThat(Fees.parse("0원")).isEqualTo(new Fee(FeeStatus.FREE, new BigDecimal("0"), false));
		assertThat(Fees.parse("1,000,020원")).isEqualTo(Fee.UNKNOWN);
		// 글자가 정확히 '유료' 하나면 유료이고 금액은 모른다(2026-12-23 결정).
		assertThat(Fees.parse("유료")).isEqualTo(new Fee(FeeStatus.PAID, null, false));
	}

	@Test
	void 십만_이상인_금액은_원천_오류로_보고_미확인이다() {
		// 1004섬수석미술관·세계조개박물관 adultChrge "1000020"(2026-12-21 결정).
		assertThat(Fees.parse("1000020")).isEqualTo(Fee.UNKNOWN);
		assertThat(Fees.parse("100000")).isEqualTo(Fee.UNKNOWN);
		assertThat(Fees.parse("99999").status()).isEqualTo(FeeStatus.PAID);
		assertThat(Fees.parse("35000").status()).isEqualTo(FeeStatus.PAID);
	}

	@Test
	void 원천끼리_금액이_다르면_충돌이고_미확인이다() {
		Fee fee = Fees.resolve(Fee.UNKNOWN, List.of(
				new FeeClaim("TOURAPI", LocalDate.of(2026, 12, 1), "3000"),
				new FeeClaim("MUSEUM", LocalDate.of(2026, 1, 1), "1000")));
		assertThat(fee).isEqualTo(new Fee(FeeStatus.UNKNOWN, null, true));
	}

	@Test
	void 글자_무료와_숫자_0은_같은_말이라_충돌이_아니다() {
		// 가천박물관 130105: TourAPI는 '무료', 박물관 표준데이터는 '0'이다(2026-12-20 실측).
		Fee fee = Fees.resolve(Fee.UNKNOWN, List.of(
				new FeeClaim("TOURAPI", LocalDate.of(2026, 12, 1), "무료"),
				new FeeClaim("MUSEUM", LocalDate.of(2026, 1, 1), "0")));
		assertThat(fee.status()).isEqualTo(FeeStatus.FREE);
		assertThat(fee.amount()).isEqualByComparingTo(BigDecimal.ZERO);
		assertThat(fee.conflict()).isFalse();
		// 무료와 유료 금액은 충돌이다.
		assertThat(Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, "무료"), new FeeClaim("MUSEUM", null, "1000"))))
				.isEqualTo(new Fee(FeeStatus.UNKNOWN, null, true));
	}

	@Test
	void 문장이_다른_원천의_금액과_같은_말을_하면_충돌이_아니다() {
		// 강화역사박물관: 표준 "3000", TourAPI는 문장. 문장 안에 같은 금액이 그대로 있으면 다르다고 하지 않는다(2026-12-23 결정).
		Fee same = Fees.resolve(Fee.UNKNOWN, List.of(
				new FeeClaim("TOURAPI", null, "[개인]- 일반 3,000원- 어린이·청소년·군인 2,000원[단체]- 일반 2,500원"),
				new FeeClaim("MUSEUM", null, "3000")));
		assertThat(same.status()).isEqualTo(FeeStatus.PAID);
		assertThat(same.amount()).isEqualByComparingTo("3000");
		assertThat(same.conflict()).isFalse();
		// 금액이 문장에 없으면 충돌이다. 가회민화박물관 "5,000원"과 "2000", 강릉커피박물관.
		assertThat(Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, "5,000원"), new FeeClaim("MUSEUM", null, "2000"))))
				.isEqualTo(new Fee(FeeStatus.UNKNOWN, null, true));
		assertThat(Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, "1인 1음료 주문 시 무료 관람"), new FeeClaim("MUSEUM", null, "5000"))))
				.isEqualTo(new Fee(FeeStatus.UNKNOWN, null, true));
		// 13,000원은 3,000원이 아니다(앞에 숫자가 이어지면 같은 금액으로 보지 않는다).
		assertThat(Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, "일반 13,000원"), new FeeClaim("MUSEUM", null, "3000"))).conflict())
				.isTrue();
		// 0원(무료)과 문장: '무료'가 있고 금액도 '유료'도 없을 때만 같은 말로 본다.
		for (String sentence : List.of("무료 전시", "무료※ 예약제운영(온라인 및 현장 키오스크)", "무료로 이용 가능")) {
			Fee free = Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, sentence), new FeeClaim("MUSEUM", null, "0")));
			assertThat(free).as("입력 %s", sentence).isEqualTo(new Fee(FeeStatus.FREE, new BigDecimal("0"), false));
		}
		// '무료'로 시작하지만 돈이 드는 경우를 덧붙인 문장: 다르다고도 무료라고도 하지 않고 미확인이다(2026-12-23 결정, 국립중앙박물관 등).
		for (String sentence : List.of("무료(김치체험학교 유료)", "무료 ※ 체험료는 별도", "무료※ 단, 유료 특별 전시 제외",
				"무료※ 단, 특별 전시는 관람료 발생할 수 있음", "무료 ※ 일부 시설 및 교육에는 요금이 발생할 수 있음")) {
			Fee noted = Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, sentence), new FeeClaim("MUSEUM", null, "0")));
			assertThat(noted).as("입력 %s", sentence).isEqualTo(Fee.UNKNOWN);
		}
		// 조건 붙은 무료와 유료 금액은 여전히 충돌이다.
		assertThat(Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, "무료 ※ 체험료는 별도"), new FeeClaim("MUSEUM", null, "3000")))
				.conflict()).isTrue();
		for (String sentence : List.of("[상설전시] - 무료 [기획전시] - 개인 2,000원", "※ 자세한 사항은 전화 문의 요망",
				"- 일반 1,000원- 청소년 700원※ 무료- 만6세 이하", "전시별로 상이함")) {
			Fee mixed = Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, sentence), new FeeClaim("MUSEUM", null, "0")));
			assertThat(mixed).as("입력 %s", sentence).isEqualTo(new Fee(FeeStatus.UNKNOWN, null, true));
		}
		// '유료'와 금액은 같은 말이고 금액을 쓴다. '유료'와 무료는 충돌이다.
		assertThat(Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, "유료"), new FeeClaim("MUSEUM", null, "3000"))).amount())
				.isEqualByComparingTo("3000");
		assertThat(Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, "유료"), new FeeClaim("MUSEUM", null, "0"))).conflict()).isTrue();
		// 문장끼리는 견줄 금액이 없어 지금처럼 충돌이다.
		assertThat(Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("TOURAPI", null, "일반 3,000원"), new FeeClaim("MUSEUM", null, "어른 3,000원"))).conflict())
				.isTrue();
	}

	@Test
	void 값이_빠진_새_응답은_기존_요금을_지우지_않는다() {
		Fee existing = Fees.parse("3000");
		assertThat(Fees.resolve(existing, List.of())).isEqualTo(existing);
		assertThat(Fees.resolve(existing, List.of(new FeeClaim("MUSEUM", LocalDate.of(2026, 1, 1), null)))).isEqualTo(existing);
		assertThat(Fees.resolve(existing, List.of(new FeeClaim("MUSEUM", LocalDate.of(2026, 1, 1), " ")))).isEqualTo(existing);
	}

	// ---- 최신 값 고르기 ----

	@Test
	void 같은_기준일에_값이_다르면_충돌이다() {
		LocalDate ref = LocalDate.of(2026, 1, 1);
		Fee fee = Fees.resolve(Fee.UNKNOWN, List.of(new FeeClaim("MUSEUM", ref, "1000"), new FeeClaim("MUSEUM", ref, "3000")));
		assertThat(fee).isEqualTo(new Fee(FeeStatus.UNKNOWN, null, true));
	}

	@Test
	void 나중에_받은_오래된_기준일은_최신_값을_덮지_않는다() {
		Fee fee = Fees.resolve(Fee.UNKNOWN, List.of(
				new FeeClaim("MUSEUM", LocalDate.of(2026, 1, 1), "1000"),
				new FeeClaim("MUSEUM", LocalDate.of(2025, 1, 1), "500")));
		assertThat(fee).isEqualTo(new Fee(FeeStatus.PAID, new BigDecimal("1000"), false));
	}

	// ---- 식별과 중복 (표준 원천) ----

	@Test
	void 괄호와_공백을_지워도_같은_시설이면_같은_대상이다() {
		String a = Identity.museumKey("대구 교육 박물관", "대구광역시 북구 대동로 1 (산격동)", null, "교육청", "행1");
		String b = Identity.museumKey("대구교육박물관", "대구광역시 북구 대동로 1", null, "교육청", "행2");
		assertThat(a).isEqualTo(b);
	}

	@Test
	void 건물_번호가_다르면_다른_대상이다() {
		String a = Identity.museumKey("대구교육박물관", "대동로 1", null, "교육청", "행1");
		String b = Identity.museumKey("대구교육박물관", "대동로 11", null, "교육청", "행2");
		assertThat(a).isNotEqualTo(b);
	}

	@Test
	void 축제는_해마다_다른_회차다() {
		String y2025 = Identity.festivalKey("문화축전", "경상남도 양산시 중앙로 39", null, "양산시", "2025-09-26", "2025-09-28", "양산천", "행1");
		String y2026 = Identity.festivalKey("문화축전", "경상남도 양산시 중앙로 39", null, "양산시", "2026-09-26", "2026-09-28", "양산천", "행2");
		assertThat(y2025).isNotEqualTo(y2026);
	}

	@Test
	void 주소나_기관이_없으면_다른_행과_합치지_않는다() {
		String a = Identity.museumKey("어느박물관", null, null, "교육청", "원문 가");
		String b = Identity.museumKey("어느박물관", null, null, "교육청", "원문 나");
		assertThat(a).startsWith("unresolved:");
		assertThat(a).isNotEqualTo(b);
		assertThat(Identity.museumKey("어느박물관", "대동로 1", null, "", "원문 다")).startsWith("unresolved:");
		// 도로명 주소가 없으면 지번 주소를 쓴다.
		assertThat(Identity.museumKey("어느박물관", "", "산격동 1", "교육청", "원문 라")).doesNotStartWith("unresolved:");
	}

	// ---- 사진 ----

	@Test
	void 사진은_제1유형이고_주소_형식이_맞을_때만_쓴다() {
		String url = "http://tong.visitkorea.or.kr/cms/resource/98/3487598_image2_1.jpg";
		assertThat(Photos.merge(null, url, "Type1")).isEqualTo("https://tong.visitkorea.or.kr/cms/resource/98/3487598_image2_1.jpg");
		assertThat(Photos.merge(null, "https://tong.visitkorea.or.kr/cms/resource/16/4143316_image2_1.JPG", "Type1")).isNotNull();
		assertThat(Photos.merge(null, url, "Type3")).isNull();
		assertThat(Photos.merge(null, url, "")).isNull();
		assertThat(Photos.merge(null, url, "Type9")).isNull();
		assertThat(Photos.merge(null, "https://example.com/a.jpg", "Type1")).isNull();
		assertThat(Photos.merge(null, "https://tong.visitkorea.or.kr/cms/resource/98/3487598_image2_1.jpg?x=1", "Type1")).isNull();
	}

	@Test
	void 유형이_바뀌면_사진을_끄고_빈_값이면_기존_사진을_둔다() {
		String kept = "https://tong.visitkorea.or.kr/cms/resource/98/3487598_image2_1.jpg";
		assertThat(Photos.merge(kept, "https://tong.visitkorea.or.kr/cms/resource/98/3487598_image2_1.jpg", "Type3")).isNull();
		assertThat(Photos.merge(kept, "", "")).isEqualTo(kept);
		assertThat(Photos.merge(kept, null, null)).isEqualTo(kept);
	}

	private static LocalDate day(int d) {
		return LocalDate.of(2026, 10, d);
	}

	private static Pair pair(int start, int end) {
		return new Pair(day(start), day(end));
	}

}
