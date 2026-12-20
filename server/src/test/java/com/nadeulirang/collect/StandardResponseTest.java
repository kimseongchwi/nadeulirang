package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.TourApiResponse.Page;

/** docs/data.md 1장 '응답 형식'의 표준데이터 줄을 옮긴 테스트. */
class StandardResponseTest {

	@Test
	void 최상위에_header와_body가_있는_응답을_읽는다() {
		// 2026-12-20 박물관 표준데이터가 실제로 이 모양으로 왔다.
		Page page = StandardResponse.parse("""
				{"header":{"resultCode":"00","resultMsg":"NORMAL SERVICE."},
				 "body":{"items":{"item":[{"fcltyNm":"가"},{"fcltyNm":"나"}]},"numOfRows":3,"pageNo":1,"totalCount":1073}}""");
		assertThat(page.totalCount()).isEqualTo(1073);
		assertThat(page.items()).hasSize(2);
	}

	@Test
	void response로_감싼_응답과_items가_배열인_응답도_읽는다() {
		Page page = StandardResponse.parse("""
				{"response":{"header":{"resultCode":"00"},"body":{"items":[{"fcltyNm":"가"}],"totalCount":"1"}}}""");
		assertThat(page.totalCount()).isEqualTo(1);
		assertThat(page.items()).hasSize(1);
	}

	@Test
	void NODATA는_실패가_아니라_영건이다() {
		// 2026-12-20 이름 필터에 맞는 행이 없을 때와 마지막 쪽을 넘겼을 때 이 모양으로 왔다.
		Page page = StandardResponse.parse("{\"header\":{\"resultCode\":\"03\",\"resultMsg\":\"NODATA_ERROR\"},\"body\":null}");
		assertThat(page.totalCount()).isZero();
		assertThat(page.items()).isEmpty();
	}

	@Test
	void 오류_코드를_읽고_원문은_싣지_않는다() {
		assertThatThrownBy(() -> StandardResponse.parse("{\"header\":{\"resultCode\":\"22\",\"resultMsg\":\"serviceKey=abc\"},\"body\":null}"))
				.isInstanceOfSatisfying(SourceException.class, e -> {
					assertThat(e.code()).isEqualTo("22");
					assertThat(e.getMessage()).doesNotContain("abc");
				});
		assertThatThrownBy(() -> StandardResponse.parse(
				"<OpenAPI_ServiceResponse><cmmMsgHeader><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>"))
				.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.code()).isEqualTo("30"));
		assertThatThrownBy(() -> StandardResponse.parse("{\"OpenAPI_ServiceResponse\":{\"cmmMsgHeader\":{\"returnReasonCode\":\"10\"}}}"))
				.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.code()).isEqualTo("10"));
	}

	@Test
	void 모양이_어긋난_응답은_실패다() {
		String[] bodies = { "", "{}", "{\"header\":{},\"body\":{}}",
				"{\"header\":{\"resultCode\":\"00\"},\"body\":{\"items\":[],\"totalCount\":\"많음\"}}",
				"{\"header\":{\"resultCode\":\"00\"},\"body\":{\"items\":[],\"totalCount\":5}}",
				"{\"header\":{\"resultCode\":\"00\"},\"body\":{\"items\":[\"글자\"],\"totalCount\":1}}",
				"{\"header\":{\"resultCode\":\"00\"},\"body\":{\"items\":[{},{}],\"totalCount\":1}}" };
		for (String body : bodies) {
			assertThatThrownBy(() -> StandardResponse.parse(body)).as(body)
					.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.code()).isEqualTo("INVALID"));
		}
	}

}
