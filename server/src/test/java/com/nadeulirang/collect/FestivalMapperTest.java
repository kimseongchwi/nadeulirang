package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Fees.FeeStatus;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 전국문화축제표준데이터의 행을 가공한 값으로 바꾸는 규칙(docs/data.md '날짜', '식별과 중복', '요금 상태').
 * 행은 2026-12-20에 실제로 받은 응답의 모양을 따랐다.
 */
class FestivalMapperTest {

	private static final ObjectMapper JSON = new ObjectMapper();

	private static final String ROW = """
			{"fstvlNm":"담양대나무축제","opar":"담양종합체육관+죽녹원+담빛음악당 일원","fstvlStartDate":"2026-05-01","fstvlEndDate":"2026-05-05",
			 "fstvlCo":"대나무 체험","mnnstNm":"(사)담양대나무축제위원회","auspcInsttNm":"(사)담양대나무축제위원회","suprtInsttNm":"",
			 "phoneNumber":"061-380-3152","homepageUrl":"www.bamboofestival.co.kr","relateInfo":"",
			 "rdnmadr":"전남광주통합특별시 담양군 담양읍 죽녹원로 130","lnmadr":"전남광주통합특별시 담양군 담양읍 향교리 272",
			 "latitude":"35.32520648","longitude":"126.9878901","referenceDate":"2026-09-16","insttCode":"B551011","insttNm":"한국관광공사"}""";

	private static JsonNode row(String... replacements) {
		String text = ROW;
		for (int i = 0; i < replacements.length; i += 2) {
			assertThat(text).contains(replacements[i]);
			text = text.replace(replacements[i], replacements[i + 1]);
		}
		return JSON.readTree(text);
	}

	private static SourceItem item(JsonNode... rows) {
		return FestivalMapper.toItem(FestivalMapper.key(rows[0]), List.of(rows));
	}

	@Test
	void 행을_가공한_값으로_바꾼다() {
		SourceItem item = item(row());
		assertThat(item.kind()).isEqualTo(Kind.FESTIVAL);
		assertThat(item.title()).isEqualTo("담양대나무축제");
		assertThat(item.startDate()).isEqualTo(LocalDate.of(2026, 5, 1));
		assertThat(item.endDate()).isEqualTo(LocalDate.of(2026, 5, 5));
		assertThat(item.scheduleConflict()).isFalse();
		assertThat(item.addr1()).isEqualTo("전남광주통합특별시 담양군 담양읍 죽녹원로 130");
		assertThat(item.longitude()).isEqualByComparingTo("126.9878901");
		assertThat(item.latitude()).isEqualByComparingTo("35.32520648");
		assertThat(item.tel()).isEqualTo("061-380-3152");
		assertThat(item.sourceModified()).isEqualTo(LocalDateTime.of(2026, 9, 16, 0, 0));
		assertThat(item.imageUrl()).isNull();
	}

	@Test
	void 이_원천에는_요금_필드가_없어서_무료가_아니라_미확인이다() {
		SourceItem item = item(row());
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(item.feeAmount()).isNull();
		assertThat(item.feeText()).isNull();
		assertThat(item.feeConflict()).isFalse();
	}

	@Test
	void 같은_축제도_해마다_다른_회차다() {
		JsonNode y2026 = row();
		JsonNode y2025 = row("2026-05-01", "2025-05-02", "2026-05-05", "2025-05-06");
		assertThat(FestivalMapper.key(y2026)).isNotEqualTo(FestivalMapper.key(y2025));
		assertThat(FestivalMapper.key(y2026)).startsWith("담양대나무축제|전남광주통합특별시담양군담양읍죽녹원로130|담양대나무축제위원회|2026-05-01|2026-05-05|");
	}

	@Test
	void 기준일이_개최_기간보다_한참_뒤여도_기간은_행의_값_그대로다() {
		// 양산삽량문화축전 사례: 기준일은 2026-08-10인데 개최 기간은 2025-09-26~28이다. 기준일을 보고 올해 일정으로 옮기지 않는다.
		SourceItem item = item(row("2026-05-01", "2025-09-26", "2026-05-05", "2025-09-28", "2026-09-16", "2026-08-10"));
		assertThat(item.startDate()).isEqualTo(LocalDate.of(2025, 9, 26));
		assertThat(item.endDate()).isEqualTo(LocalDate.of(2025, 9, 28));
		assertThat(item.sourceModified()).isEqualTo(LocalDateTime.of(2026, 8, 10, 0, 0));
	}

	@Test
	void 달력에_없는_날이거나_시작이_끝보다_늦으면_일정은_미확인이다() {
		for (JsonNode bad : new JsonNode[] { row("2026-05-01", "2026-02-30"), row("2026-05-01", "2026-06-01"), row("2026-05-05", "") }) {
			SourceItem item = item(bad);
			assertThat(item.title()).isEqualTo("담양대나무축제");
			assertThat(item.startDate()).isNull();
			assertThat(item.endDate()).isNull();
		}
	}

	@Test
	void 같은_회차_두_행은_대상_하나이고_기준일이_최근인_값을_쓴다() {
		JsonNode older = row("2026-09-16", "2026-03-01", "061-380-3152", "061-000-0000");
		JsonNode latest = row("죽녹원로 130\"", "죽녹원로 130 (향교리)\"");
		assertThat(FestivalMapper.key(older)).isEqualTo(FestivalMapper.key(latest));
		SourceItem item = item(latest, older);
		assertThat(item.tel()).isEqualTo("061-380-3152");
		assertThat(item.addr1()).isEqualTo("전남광주통합특별시 담양군 담양읍 죽녹원로 130 (향교리)");
		assertThat(item.startDate()).isEqualTo(LocalDate.of(2026, 5, 1));
	}

	@Test
	void 주소나_주관기관이_없는_행은_다른_행과_합치지_않는다() {
		JsonNode a = row("\"mnnstNm\":\"(사)담양대나무축제위원회\"", "\"mnnstNm\":\"\"");
		JsonNode b = row("\"mnnstNm\":\"(사)담양대나무축제위원회\"", "\"mnnstNm\":\"\"", "2026-09-16", "2026-03-01");
		assertThat(FestivalMapper.key(a)).startsWith("unresolved:").isNotEqualTo(FestivalMapper.key(b));
	}

	@Test
	void 끝난_회차인지는_종료일로만_가린다() {
		LocalDate today = LocalDate.of(2026, 12, 20);
		assertThat(FestivalMapper.ended(row(), today)).isTrue();
		assertThat(FestivalMapper.ended(row("2026-05-01", "2026-12-19", "2026-05-05", "2026-12-20"), today)).isFalse();
		// 종료일을 읽을 수 없으면 끝났다고 보지 않는다.
		assertThat(FestivalMapper.ended(row("2026-05-05", ""), today)).isFalse();
	}

}
