package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Fees.FeeStatus;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 전국박물관미술관정보표준데이터의 행을 가공한 값으로 바꾸는 규칙(docs/data.md '요금 상태', '식별과 중복', '최신 값 고르기').
 * 행은 2026-12-20에 실제로 받은 응답의 모양을 따랐다. 금액과 기준일은 사례에 맞춰 바꿔 쓴다.
 */
class MuseumMapperTest {

	private static final ObjectMapper JSON = new ObjectMapper();

	private static final String ROW = """
			{"fcltyNm":"을지대학교 범석의학박물관","fcltyType":"대학","rdnmadr":"경기도 성남시 수정구 산성대로 553",
			 "lnmadr":"경기도 성남시 수정구 양지동 212","latitude":"37.461204","longitude":"127.165427",
			 "operPhoneNumber":"031-740-7339","operInstitutionNm":"을지대학교","homepageUrl":"http://eulji.ac.kr/medical_museum",
			 "weekdayOperOpenHhmm":"10:00","weekdayOperColseHhmm":"17:00","holidayOperOpenHhmm":"00:00","holidayCloseOpenHhmm":"00:00",
			 "rstdeInfo":"토요일+일요일+공휴일","adultChrge":"1000","yngbgsChrge":"500","childChrge":"0","etcChrgeInfo":"",
			 "phoneNumber":"031-740-7000","institutionNm":"학교법인을지학원","referenceDate":"2026-06-30",
			 "insttCode":"3780000","insttNm":"경기도 성남시"}""";

	private static JsonNode row(String... replacements) {
		String text = ROW;
		for (int i = 0; i < replacements.length; i += 2) {
			assertThat(text).contains(replacements[i]);
			text = text.replace(replacements[i], replacements[i + 1]);
		}
		return JSON.readTree(text);
	}

	private static SourceItem item(JsonNode... rows) {
		return MuseumMapper.toItem(MuseumMapper.key(rows[0]), List.of(rows));
	}

	@Test
	void 행을_가공한_값으로_바꾼다() {
		SourceItem item = item(row());
		assertThat(item.sourceId()).isEqualTo("을지대학교범석의학박물관|경기도성남시수정구산성대로553|을지대학교");
		assertThat(item.kind()).isEqualTo(Kind.MUSEUM);
		assertThat(item.title()).isEqualTo("을지대학교 범석의학박물관");
		assertThat(item.addr1()).isEqualTo("경기도 성남시 수정구 산성대로 553");
		assertThat(item.longitude()).isEqualByComparingTo("127.165427");
		assertThat(item.latitude()).isEqualByComparingTo("37.461204");
		// 운영기관 전화(operPhoneNumber)를 쓴다. 관리기관 전화(phoneNumber)는 쓰지 않는다.
		assertThat(item.tel()).isEqualTo("031-740-7339");
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.PAID);
		assertThat(item.feeAmount()).isEqualByComparingTo(new BigDecimal("1000"));
		assertThat(item.feeText()).isEqualTo("1000");
		// 기준일(referenceDate)이 이 원천의 수정 시각 노릇을 한다.
		assertThat(item.sourceModified()).isEqualTo(LocalDateTime.of(2026, 6, 30, 0, 0));
		// 표준데이터에는 TourAPI의 분류·지역 코드와 사진이 없다.
		assertThat(item.contentTypeId()).isNull();
		assertThat(item.sidoCode()).isNull();
		assertThat(item.imageUrl()).isNull();
		assertThat(item.startDate()).isNull();
	}

	@Test
	void 도로명주소가_없으면_지번주소를_쓴다() {
		assertThat(item(row("경기도 성남시 수정구 산성대로 553", "")).addr1()).isEqualTo("경기도 성남시 수정구 양지동 212");
	}

	@Test
	void 관람료_0원은_무료이고_빈_값은_미확인이다() {
		SourceItem free = item(row("\"adultChrge\":\"1000\"", "\"adultChrge\":\"0\""));
		assertThat(free.feeStatus()).isEqualTo(FeeStatus.FREE);
		assertThat(free.feeAmount()).isEqualByComparingTo(BigDecimal.ZERO);

		// 빈 값·null·필드 없음은 무료가 아니다. 청소년·어린이가 0원이어도 어른 요금을 무료로 보지 않는다.
		for (String empty : new String[] { "\"adultChrge\":\"\"", "\"adultChrge\":null", "\"x\":\"\"" }) {
			SourceItem unknown = item(row("\"adultChrge\":\"1000\"", empty, "\"yngbgsChrge\":\"500\"", "\"yngbgsChrge\":\"0\""));
			assertThat(unknown.feeStatus()).as(empty).isEqualTo(FeeStatus.UNKNOWN);
			assertThat(unknown.feeAmount()).as(empty).isNull();
			assertThat(unknown.feeText()).as(empty).isNull();
		}
	}

	@Test
	void 문장인_관람료는_미확인이고_원문만_남긴다() {
		// 금액 하나만 적힌 "3,000"·"1000원"은 2026-12-23부터 금액이다(DataRulesTest).
		for (String raw : new String[] { "어른 3,000", "무료 관람", "1000원부터" }) {
			SourceItem item = item(row("\"adultChrge\":\"1000\"", "\"adultChrge\":\"" + raw + "\""));
			assertThat(item.feeStatus()).as(raw).isEqualTo(FeeStatus.UNKNOWN);
			assertThat(item.feeAmount()).as(raw).isNull();
			assertThat(item.feeText()).as(raw).isEqualTo(raw);
		}
	}

	@Test
	void 좌표가_비었거나_우리나라_밖이면_좌표가_없는_것이다() {
		assertThat(item(row("127.165427", "")).latitude()).isNull();
		assertThat(item(row("127.165427", "0", "37.461204", "0")).longitude()).isNull();
		// 위도와 경도가 바뀌어 들어간 행
		assertThat(item(row("37.461204", "X", "127.165427", "37.461204", "X", "127.165427")).longitude()).isNull();
	}

	@Test
	void 같은_시설_세_행은_대상_하나이고_기준일이_가장_최근인_값을_쓴다() {
		// 대구교육박물관 사례: 같은 시설이 3행 나오고 기준일·개관 시각·주소 괄호가 서로 다르다.
		JsonNode a = row("2026-06-30", "2024-01-01", "\"adultChrge\":\"1000\"", "\"adultChrge\":\"500\"");
		JsonNode b = row("산성대로 553\"", "산성대로 553 (양지동)\"", "10:00", "09:00");
		JsonNode c = row("2026-06-30", "2025-01-01", "\"adultChrge\":\"1000\"", "\"adultChrge\":\"700\"");
		assertThat(MuseumMapper.key(a)).isEqualTo(MuseumMapper.key(b)).isEqualTo(MuseumMapper.key(c));

		SourceItem item = item(a, b, c);
		assertThat(item.feeAmount()).isEqualByComparingTo(new BigDecimal("1000"));
		assertThat(item.feeConflict()).isFalse();
		assertThat(item.addr1()).isEqualTo("경기도 성남시 수정구 산성대로 553 (양지동)");
		assertThat(item.sourceModified()).isEqualTo(LocalDateTime.of(2026, 6, 30, 0, 0));
	}

	@Test
	void 나중에_받은_오래된_기준일은_최신_값을_덮지_않는다() {
		JsonNode latest = row();
		JsonNode older = row("2026-06-30", "2025-01-01", "\"adultChrge\":\"1000\"", "\"adultChrge\":\"3000\"", "031-740-7339", "031-000-0000");
		SourceItem item = item(latest, older);
		assertThat(item.feeAmount()).isEqualByComparingTo(new BigDecimal("1000"));
		assertThat(item.tel()).isEqualTo("031-740-7339");
	}

	@Test
	void 기준일이_같은데_관람료가_다르면_충돌이고_미확인이다() {
		SourceItem item = item(row(), row("\"adultChrge\":\"1000\"", "\"adultChrge\":\"3000\""));
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(item.feeAmount()).isNull();
		assertThat(item.feeConflict()).isTrue();
	}

	@Test
	void 관람료가_빠진_새_행은_전에_받은_관람료를_지우지_않는다() {
		JsonNode before = row("2026-06-30", "2025-06-30");
		JsonNode after = row("\"adultChrge\":\"1000\"", "\"adultChrge\":\"\"", "031-740-7339", "");
		SourceItem item = item(before, after);
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.PAID);
		assertThat(item.feeAmount()).isEqualByComparingTo(new BigDecimal("1000"));
		assertThat(item.tel()).isEqualTo("031-740-7339");
		assertThat(item.sourceModified()).isEqualTo(LocalDateTime.of(2026, 6, 30, 0, 0));
	}

	@Test
	void 주소나_운영기관이_없는_행은_다른_행과_합치지_않는다() {
		JsonNode a = row("\"operInstitutionNm\":\"을지대학교\"", "\"operInstitutionNm\":\"\"");
		JsonNode b = row("\"operInstitutionNm\":\"을지대학교\"", "\"operInstitutionNm\":\"\"", "2026-06-30", "2025-06-30");
		assertThat(MuseumMapper.key(a)).startsWith("unresolved:").isNotEqualTo(MuseumMapper.key(b));
	}

}
