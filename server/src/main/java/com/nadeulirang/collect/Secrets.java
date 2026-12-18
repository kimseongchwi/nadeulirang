package com.nadeulirang.collect;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/** 응답·오류·로그에 인증키가 남지 않게 지운다(docs/data.md '키 제거'). */
public final class Secrets {

	private Secrets() {
	}

	public static String scrub(String text, String key) {
		if (text == null) {
			return null;
		}
		String result = text.replaceAll("(?i)serviceKey=[^&\\s\"'<>]*", "serviceKey=***");
		if (key == null || key.isEmpty()) {
			return result;
		}
		String once = URLEncoder.encode(key, StandardCharsets.UTF_8);
		String twice = URLEncoder.encode(once, StandardCharsets.UTF_8);
		for (String secret : new String[] { key, once, twice, jsonEscaped(key) }) {
			result = result.replace(secret, "***");
		}
		return result;
	}

	/** JSON 안에서 +, /, = 같은 글자가 \u002B처럼 바뀌어 나오는 경우. */
	private static String jsonEscaped(String key) {
		StringBuilder escaped = new StringBuilder();
		for (char c : key.toCharArray()) {
			escaped.append(Character.isLetterOrDigit(c) ? String.valueOf(c) : String.format("\\u%04X", (int) c));
		}
		return escaped.toString();
	}

}
