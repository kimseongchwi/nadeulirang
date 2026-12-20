package com.nadeulirang.collect;

import java.util.List;

import com.nadeulirang.collect.TourApiResponse.Page;

import tools.jackson.databind.JsonNode;

/**
 * 표준데이터(api.data.go.kr/openapi) 응답 본문을 읽어 행 목록으로 바꾼다(docs/data.md '응답 형식').
 *
 * 문제: TourAPI와 결과 코드가 다르고(성공 00), 0건을 오류처럼 생긴 03 NODATA_ERROR로 준다.
 *       header·body가 최상위에 있는 응답과 response 안에 있는 응답을 둘 다 봤다.
 * 선택: 03은 실패가 아니라 0건이다. 그 밖의 검사는 TourAPI와 같다(아는 모양만 받는다).
 */
public final class StandardResponse {

	private StandardResponse() {
	}

	public static Page parse(String body) {
		JsonNode root = TourApiResponse.root(body);
		JsonNode response = root.has("response") ? root.path("response") : root;
		String resultCode = TourApiResponse.text(response.path("header"), "resultCode");
		if (resultCode == null) {
			throw new SourceException("INVALID");
		}
		if ("03".equals(resultCode)) {
			return new Page(0, List.of());
		}
		if (!"00".equals(resultCode)) {
			throw new SourceException(resultCode.matches("[0-9A-Za-z_]{1,20}") ? resultCode : "INVALID");
		}
		JsonNode bodyNode = response.path("body");
		int totalCount = TourApiResponse.totalCount(bodyNode.get("totalCount"));
		List<JsonNode> items = TourApiResponse.items(bodyNode.get("items"));
		if (items.size() > TourApiResponse.MAX_ROWS || items.size() > totalCount || (totalCount > 0 && items.isEmpty())) {
			throw new SourceException("INVALID");
		}
		return new Page(totalCount, items);
	}

}
