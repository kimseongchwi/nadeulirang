package com.nadeulirang.collect;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * TourAPI 응답 본문을 읽어 행 목록으로 바꾼다(docs/data.md '응답 형식').
 *
 * 문제: 같은 API인데 응답 모양이 여럿이다. 행이 하나면 객체, 여럿이면 배열, 0건이면 빈 글자(""), 오류는 전혀 다른 구조나 XML로 온다.
 * 선택: 아는 모양만 받는다. 조금이라도 어긋나면 값을 추측하지 않고 실패로 돌린다. 0건은 실패가 아니다.
 */
public final class TourApiResponse {

	public static final int MAX_ROWS = 20;

	private static final ObjectMapper JSON = new ObjectMapper();
	private static final Pattern XML_CODE = Pattern.compile("<returnReasonCode>\\s*([0-9A-Za-z_]{1,20})\\s*</returnReasonCode>");

	private TourApiResponse() {
	}

	public record Page(int totalCount, List<JsonNode> items) {
	}

	public static Page parse(String body) {
		return parse(body, MAX_ROWS);
	}

	/** @param maxRows 한 쪽에 달라고 한 행 수. 이보다 많이 오면 받지 않는다 */
	static Page parse(String body, int maxRows) {
		JsonNode response = root(body).path("response");
		String resultCode = text(response.path("header"), "resultCode");
		if (resultCode == null) {
			throw new SourceException("INVALID");
		}
		if (!"0000".equals(resultCode)) {
			throw new SourceException(resultCode.matches("[0-9A-Za-z_]{1,20}") ? resultCode : "INVALID");
		}
		JsonNode bodyNode = response.path("body");
		int totalCount = totalCount(bodyNode.get("totalCount"));
		List<JsonNode> items = items(bodyNode.get("items"));
		if (items.size() > maxRows || items.size() > totalCount || (totalCount > 0 && items.isEmpty())) {
			throw new SourceException("INVALID");
		}
		return new Page(totalCount, items);
	}

	/** 본문을 JSON으로 읽는다. XML 오류나 파라미터 오류 구조면 그 코드로 실패한다. 표준데이터도 같은 모양이라 함께 쓴다. */
	static JsonNode root(String body) {
		JsonNode root;
		try {
			root = JSON.readTree(body == null ? "" : body);
		}
		catch (JacksonException e) {
			// JSON을 달라고 했는데 XML 오류가 온 경우. 코드만 읽고 원문은 버린다.
			Matcher matcher = XML_CODE.matcher(body == null ? "" : body);
			throw new SourceException(matcher.find() ? matcher.group(1) : "INVALID");
		}
		String reason = text(root.path("OpenAPI_ServiceResponse").path("cmmMsgHeader"), "returnReasonCode");
		if (reason != null) {
			throw new SourceException(reason);
		}
		return root;
	}

	static int totalCount(JsonNode node) {
		String text = node == null ? "" : node.isString() ? node.stringValue() : node.toString();
		if (!text.matches("[0-9]{1,9}")) {
			throw new SourceException("INVALID");
		}
		return Integer.parseInt(text);
	}

	/** items는 배열, {"item":[...]}, {"item":{...}}, ""(0건) 네 가지로 온다. */
	static List<JsonNode> items(JsonNode node) {
		List<JsonNode> rows = new ArrayList<>();
		if (node == null || node.isNull() || (node.isString() && node.stringValue().isBlank())) {
			return rows;
		}
		JsonNode list = node.isObject() ? node.get("item") : node;
		if (list != null && list.isObject()) {
			rows.add(list);
		}
		else if (list != null && list.isArray()) {
			list.forEach(rows::add);
		}
		else {
			throw new SourceException("INVALID");
		}
		if (rows.stream().anyMatch(row -> !row.isObject())) {
			throw new SourceException("INVALID");
		}
		return rows;
	}

	/** 필드가 없거나 null이면 null. 원천은 숫자도 글자로 주므로 글자로 읽는다. */
	static String text(JsonNode node, String field) {
		JsonNode value = node.get(field);
		if (value == null || value.isNull()) {
			return null;
		}
		return value.isString() ? value.stringValue() : value.toString();
	}

}
