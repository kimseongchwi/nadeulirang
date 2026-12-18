package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.TourApiResponse.Page;

/** docs/data.md 1장 '응답 형식'과 '키 제거'를 옮긴 테스트. */
class TourApiResponseTest {

	private static String ok(int total, String items) {
		return "{\"response\":{\"header\":{\"resultCode\":\"0000\",\"resultMsg\":\"OK\"},\"body\":{\"items\":" + items
				+ ",\"numOfRows\":1,\"pageNo\":1,\"totalCount\":" + total + "}}}";
	}

	@Test
	void 행이_여러_개인_응답을_읽는다() {
		Page page = TourApiResponse.parse(ok(882, "{\"item\":[{\"contentid\":\"1\"},{\"contentid\":\"2\"}]}"));
		assertThat(page.totalCount()).isEqualTo(882);
		assertThat(page.items()).hasSize(2);
	}

	@Test
	void 행이_하나뿐인_객체_모양과_배열_모양도_읽는다() {
		assertThat(TourApiResponse.parse(ok(1, "{\"item\":{\"contentid\":\"1\"}}")).items()).hasSize(1);
		assertThat(TourApiResponse.parse(ok(1, "[{\"contentid\":\"1\"}]")).items()).hasSize(1);
	}

	@Test
	void 영건은_실패가_아니다() {
		// 2026-12-18 강경젓갈축제 소개(detailIntro2)가 실제로 이 모양으로 왔다.
		Page page = TourApiResponse.parse(ok(0, "\"\""));
		assertThat(page.totalCount()).isZero();
		assertThat(page.items()).isEmpty();
	}

	@Test
	void 모양이_어긋난_응답은_실패다() {
		assertThatThrownBy(() -> TourApiResponse.parse(ok(3, "\"\""))).isInstanceOf(SourceException.class);
		assertThatThrownBy(() -> TourApiResponse.parse(ok(1, "{\"item\":[{\"contentid\":\"1\"},{\"contentid\":\"2\"}]}")))
				.isInstanceOf(SourceException.class);
		assertThatThrownBy(() -> TourApiResponse.parse(ok(2, "{\"item\":[\"문자열\",{\"contentid\":\"2\"}]}")))
				.isInstanceOf(SourceException.class);
		assertThatThrownBy(() -> TourApiResponse.parse(
				"{\"response\":{\"header\":{\"resultCode\":\"0000\"},\"body\":{\"items\":\"\",\"totalCount\":\"많음\"}}}"))
				.isInstanceOf(SourceException.class);
		assertThatThrownBy(() -> TourApiResponse.parse("<html>점검 중</html>")).isInstanceOf(SourceException.class);
		assertThatThrownBy(() -> TourApiResponse.parse("")).isInstanceOf(SourceException.class);
	}

	@Test
	void 한_쪽이_스무_행을_넘으면_실패다() {
		StringBuilder rows = new StringBuilder();
		for (int i = 0; i < 21; i++) {
			rows.append(i == 0 ? "" : ",").append("{\"contentid\":\"").append(i).append("\"}");
		}
		assertThatThrownBy(() -> TourApiResponse.parse(ok(100, "{\"item\":[" + rows + "]}"))).isInstanceOf(SourceException.class);
	}

	@Test
	void 오류_코드를_세_가지_모양에서_읽는다() {
		assertThatThrownBy(() -> TourApiResponse.parse(
				"{\"response\":{\"header\":{\"resultCode\":\"22\",\"resultMsg\":\"LIMITED\"},\"body\":{}}}"))
				.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.code()).isEqualTo("22"));
		assertThatThrownBy(() -> TourApiResponse.parse(
				"{\"OpenAPI_ServiceResponse\":{\"cmmMsgHeader\":{\"returnReasonCode\":\"10\",\"errMsg\":\"x\"}}}"))
				.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.code()).isEqualTo("10"));
		assertThatThrownBy(() -> TourApiResponse.parse(
				"<OpenAPI_ServiceResponse><cmmMsgHeader><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>"))
				.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.code()).isEqualTo("30"));
	}

	@Test
	void 오류에는_원문을_싣지_않는다() {
		assertThatThrownBy(() -> TourApiResponse.parse("<a>serviceKey=비밀<returnReasonCode>22</returnReasonCode></a>"))
				.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.getMessage()).doesNotContain("비밀"));
	}

	@Test
	void 수집을_멈출_오류와_넘길_오류를_나눈다() {
		for (String code : new String[] { "20", "22", "30", "31" }) {
			assertThat(new SourceException(code).stopsSource()).as(code).isTrue();
		}
		// 23(초당 한도)은 영구 차단이 아니다. 이번 실행만 멈추고 다음 실행으로 넘긴다.
		assertThat(new SourceException("23").stopsSource()).isFalse();
		assertThat(new SourceException("23").stopsRun()).isTrue();
		assertThat(new SourceException("22").stopsRun()).isTrue();
		assertThat(new SourceException("TIMEOUT").stopsRun()).isFalse();
	}

	@Test
	void 글에서_키를_지운다() {
		String key = "ab+cd/ef==";
		String once = URLEncoder.encode(key, StandardCharsets.UTF_8);
		String twice = URLEncoder.encode(once, StandardCharsets.UTF_8);
		String text = "원문 " + key + " 한번 " + once + " 두번 " + twice + " 주소 https://x/y?serviceKey=zzz&pageNo=1 이스케이프 ab\\u002Bcd\\u002Fef\\u003D\\u003D 끝";
		String scrubbed = Secrets.scrub(text, key);
		assertThat(scrubbed).doesNotContain(key).doesNotContain(once).doesNotContain(twice).doesNotContain("zzz")
				.doesNotContain("\\u002B").contains("pageNo=1").contains("끝");
		assertThat(Secrets.scrub(null, key)).isNull();
	}

}
