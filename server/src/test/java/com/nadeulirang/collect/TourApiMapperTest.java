package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Fees.FeeStatus;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * TourAPI 원문을 가공한 값으로 바꾸는 규칙과, 실패·누락이 기존 값을 지우지 않는 규칙(docs/data.md '실패·빈 응답·상태').
 * 목록 행은 2026-12-18에 실제로 받은 응답의 모양을 따랐다.
 */
class TourApiMapperTest {

	private static final ObjectMapper JSON = new ObjectMapper();

	private static final String LIST_ROW = """
			{"addr1":"서울특별시 송파구 양재대로 932 (가락동)","addr2":"가락몰 3층 하늘공원","contentid":"3379778","contenttypeid":"15",
			 "eventstartdate":"20261016","eventenddate":"20261018",
			 "firstimage":"https://tong.visitkorea.or.kr/cms/resource/73/3553073_image2_1.png","cpyrhtDivCd":"Type1",
			 "mapx":"127.1107532009","mapy":"37.4960246566","modifiedtime":"20261006091502","tel":"02-3435-1000",
			 "title":"가락 옥토버페스트","lDongRegnCd":"11","lDongSignguCd":"710",
			 "lclsSystm1":"EV","lclsSystm2":"EV01","lclsSystm3":"EV010600"}""";

	private static JsonNode json(String text) {
		return JSON.readTree(text);
	}

	private static JsonNode row(String... replacements) {
		String text = LIST_ROW;
		for (int i = 0; i < replacements.length; i += 2) {
			assertThat(text).contains(replacements[i]);
			text = text.replace(replacements[i], replacements[i + 1]);
		}
		return json(text);
	}

	@Test
	void 목록_행을_가공한_값으로_바꾼다() {
		SourceItem item = TourApiMapper.toItem(null, row(), null);
		assertThat(item.sourceId()).isEqualTo("3379778");
		assertThat(item.kind()).isEqualTo(Kind.FESTIVAL);
		assertThat(item.title()).isEqualTo("가락 옥토버페스트");
		assertThat(item.sidoCode()).isEqualTo("11");
		assertThat(item.sigunguCode()).isEqualTo("710");
		assertThat(item.longitude()).isEqualByComparingTo("127.1107532009");
		assertThat(item.latitude()).isEqualByComparingTo("37.4960246566");
		assertThat(item.startDate()).isEqualTo(LocalDate.of(2026, 10, 16));
		assertThat(item.endDate()).isEqualTo(LocalDate.of(2026, 10, 18));
		assertThat(item.imageUrl()).isEqualTo("https://tong.visitkorea.or.kr/cms/resource/73/3553073_image2_1.png");
		assertThat(item.sourceModified()).isEqualTo(LocalDateTime.of(2026, 10, 6, 9, 15, 2));
		// 요금을 받은 적이 없으면 무료가 아니라 미확인이다.
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(item.feeAmount()).isNull();
	}

	@Test
	void 분류하지_않는_코드는_종류를_비워_검토_대기로_둔다() {
		SourceItem item = TourApiMapper.toItem(null, row("\"contenttypeid\":\"15\"", "\"contenttypeid\":\"14\"",
				"EV010600", "VE070600", "\"EV01\"", "\"VE07\"", "\"EV\"", "\"VE\""), null);
		assertThat(item.kind()).isNull();
	}

	@Test
	void 좌표가_비었거나_숫자가_아니면_좌표가_없는_것이다() {
		assertThat(TourApiMapper.toItem(null, row("127.1107532009", ""), null).longitude()).isNull();
		assertThat(TourApiMapper.toItem(null, row("127.1107532009", ""), null).latitude()).isNull();
		assertThat(TourApiMapper.toItem(null, row("37.4960246566", "북위"), null).latitude()).isNull();
		assertThat(TourApiMapper.toItem(null, row("127.1107532009", "0", "37.4960246566", "0"), null).longitude()).isNull();
	}

	@Test
	void 소수_자리가_긴_좌표는_열_자리로_반올림해_받는다() {
		// 2026-12-18 전국 목록에서 소수 13~17자리 좌표가 262건 나왔다.
		SourceItem item = TourApiMapper.toItem(null, row("127.1107532009", "126.97878183534239", "37.4960246566", "37.56544835496842"), null);
		assertThat(item.longitude()).isEqualByComparingTo("126.9787818353");
		assertThat(item.latitude()).isEqualByComparingTo("37.5654483550");
	}

	@Test
	void 우리나라_밖을_가리키는_좌표는_쓰지_않는다() {
		// 2026-12-18 경기도(시도 41) 행인데 117.99, 19.69로 온 것이 1건 있었다(contentid 920339).
		SourceItem item = TourApiMapper.toItem(null, row("127.1107532009", "117.9926027319", "37.4960246566", "19.6944770849"), null);
		assertThat(item.longitude()).isNull();
		assertThat(item.latitude()).isNull();
		// 독도와 마라도는 범위 안이다.
		assertThat(TourApiMapper.toItem(null, row("127.1107532009", "131.8669", "37.4960246566", "37.2426"), null).longitude()).isNotNull();
		assertThat(TourApiMapper.toItem(null, row("127.1107532009", "126.2675", "37.4960246566", "33.1144"), null).latitude()).isNotNull();
	}

	@Test
	void 제3유형_사진은_쓰지_않는다() {
		assertThat(TourApiMapper.toItem(null, row("Type1", "Type3"), null).imageUrl()).isNull();
	}

	@Test
	void 값이_빠진_새_목록_행은_기존_값을_지우지_않는다() {
		SourceItem existing = TourApiMapper.toItem(null, row(), null);
		SourceItem next = TourApiMapper.toItem(existing, row("\"20261016\"", "\"\"", "\"20261018\"", "\"\"", "가락 옥토버페스트", "",
				"127.1107532009", "", "Type1", "", "02-3435-1000", "", "20261006091502", "20261101000000"), null);
		assertThat(next.title()).isEqualTo("가락 옥토버페스트");
		assertThat(next.startDate()).isEqualTo(LocalDate.of(2026, 10, 16));
		assertThat(next.endDate()).isEqualTo(LocalDate.of(2026, 10, 18));
		assertThat(next.longitude()).isEqualByComparingTo("127.1107532009");
		assertThat(next.imageUrl()).isNotNull();
		assertThat(next.tel()).isEqualTo("02-3435-1000");
		assertThat(next.sourceModified()).isEqualTo(LocalDateTime.of(2026, 11, 1, 0, 0, 0));
	}

	@Test
	void 수정_시각이_더_오래된_목록_행은_최신_값을_덮지_않는다() {
		SourceItem existing = TourApiMapper.toItem(null, row(), null);
		SourceItem next = TourApiMapper.toItem(existing, row("가락 옥토버페스트", "옛 이름", "20261006091502", "20250101000000"), null);
		assertThat(next.title()).isEqualTo("가락 옥토버페스트");
		assertThat(next.sourceModified()).isEqualTo(LocalDateTime.of(2026, 10, 6, 9, 15, 2));
	}

	@Test
	void 소개의_요금_문장은_금액으로_바꾸지_않고_원문으로_둔다() {
		SourceItem item = TourApiMapper.toItem(null, row(),
				json("{\"eventstartdate\":\"20261016\",\"eventenddate\":\"20261018\",\"usetimefestival\":\"유료(셔틀버스 이용료 3,000원)\"}"));
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(item.feeAmount()).isNull();
		assertThat(item.feeText()).isEqualTo("유료(셔틀버스 이용료 3,000원)");
		assertThat(item.scheduleConflict()).isFalse();
	}

	@Test
	void 소개의_요금이_숫자면_금액이다() {
		SourceItem museum = TourApiMapper.toItem(null, row("\"contenttypeid\":\"15\"", "\"contenttypeid\":\"14\""),
				json("{\"usefee\":\"3000\"}"));
		assertThat(museum.feeStatus()).isEqualTo(FeeStatus.PAID);
		assertThat(museum.feeAmount()).isEqualByComparingTo(new BigDecimal("3000"));
		SourceItem free = TourApiMapper.toItem(null, row(), json("{\"usetimefestival\":\"0\"}"));
		assertThat(free.feeStatus()).isEqualTo(FeeStatus.FREE);
	}

	@Test
	void 목록과_소개의_날짜가_다르면_일정은_미확인이다() {
		SourceItem item = TourApiMapper.toItem(null, row(),
				json("{\"eventstartdate\":\"20261016\",\"eventenddate\":\"20261020\"}"));
		assertThat(item.startDate()).isNull();
		assertThat(item.endDate()).isNull();
		assertThat(item.scheduleConflict()).isTrue();
	}

	@Test
	void 소개가_없거나_값이_빠져도_기존_요금과_일정을_지우지_않는다() {
		SourceItem existing = TourApiMapper.toItem(null, row("\"contenttypeid\":\"15\"", "\"contenttypeid\":\"14\""),
				json("{\"usefee\":\"3000\"}"));
		// 소개가 정상 0건으로 온 경우: 수집기는 소개 없이(null) 다시 가공한다.
		SourceItem afterEmpty = TourApiMapper.toItem(existing, row("\"contenttypeid\":\"15\"", "\"contenttypeid\":\"14\""), null);
		assertThat(afterEmpty.feeAmount()).isEqualByComparingTo(new BigDecimal("3000"));
		assertThat(afterEmpty.feeStatus()).isEqualTo(FeeStatus.PAID);
		// 요금 필드가 빠졌거나 null인 소개
		for (String intro : new String[] { "{}", "{\"usefee\":null}", "{\"usefee\":\"\"}" }) {
			SourceItem after = TourApiMapper.toItem(existing, null, json(intro));
			assertThat(after.feeAmount()).as(intro).isEqualByComparingTo(new BigDecimal("3000"));
			assertThat(after.startDate()).isEqualTo(LocalDate.of(2026, 10, 16));
			assertThat(after.title()).isEqualTo("가락 옥토버페스트");
		}
	}

}
