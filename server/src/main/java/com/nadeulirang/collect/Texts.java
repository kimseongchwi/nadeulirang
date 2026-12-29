package com.nadeulirang.collect;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 원천 문장을 화면에 글자로만 보여 줄 수 있게 다듬는다(docs/data.md '상세 값 꺼내기').
 *
 * 문제: 소개 글에는 HTML 태그(&lt;p&gt;, &lt;br&gt;)와 기호 표기(&amp;nbsp;, &amp;times;)가 섞여 오고, 홈페이지 값에는 링크 태그나 설명 문장이 섞여 온다.
 * 선택: 태그는 지우고 줄바꿈만 남긴다. 줄바꿈 없이 붙어 온 목록("…18:00- 입장 마감…")은 항목 표시 앞에서 줄을 바꾼다. 화면은 이 글자를 HTML로 넣지 않으므로 남은 꺾쇠는 글자로 보일 뿐이다.
 *       홈페이지는 http(s) 주소만 꺼낸다. 주소가 아니면 '없음'이지 고쳐 만들지 않는다.
 */
public final class Texts {

	private static final Pattern BREAK = Pattern.compile("(?i)<br\\s*/?>|</p>|</div>|</li>");
	private static final Pattern TAG = Pattern.compile("<[a-zA-Z/!][^>]*>");
	/** 줄바꿈 없이 붙어 온 목록 표시: 글자 바로 뒤의 "- ", "※", "[제목]". ("09:00~18:00- 입장 마감 17:30") */
	private static final Pattern ITEM = Pattern.compile("(?<=[^\\s\\-~(])(?=- |※|\\[)");
	private static final Pattern NUMERIC = Pattern.compile("&#(\\d{1,7});");

	/** 로마자 악센트 글자의 기호 표기: &amp;Eacute; → É. 글자 + 악센트 이름으로 온다. */
	private static final Pattern ACCENTED = Pattern.compile("&([A-Za-z])(acute|grave|circ|uml|tilde|cedil);");

	private static final java.util.Map<String, String> ACCENTS = java.util.Map.of("acute", "\u0301", "grave", "\u0300", "circ", "\u0302",
			"uml", "\u0308", "tilde", "\u0303", "cedil", "\u0327");
	private static final Pattern URL = Pattern.compile("https?://[^\\s\"'<>]+", Pattern.CASE_INSENSITIVE);
	/** 스킴 없이 온 주소. 점이 있는 이름과 영문 최상위 도메인으로 끝나는 것만 주소로 본다. */
	private static final Pattern BARE = Pattern.compile("^[a-z0-9][a-z0-9.-]*\\.[a-z]{2,}(/[^\\s\"'<>]*)?$", Pattern.CASE_INSENSITIVE);

	/** 주소 바로 뒤에 다른 말이나 +가 붙어 온 것("www.gahoemuseum.org네이버"). 뒤에 점이 또 있으면 한글 도메인일 수 있어 자르지 않는다. */
	private static final Pattern GLUED = Pattern.compile("^((?:[a-z0-9-]+\\.)+[a-z]{2,})[가-힣+][^.]*$", Pattern.CASE_INSENSITIVE);

	private Texts() {
	}

	/** 태그를 지우고 기호 표기를 글자로 되돌린 문장. 남는 글자가 없으면 null. */
	public static String plain(String text) {
		if (text == null) {
			return null;
		}
		String value = TAG.matcher(BREAK.matcher(text).replaceAll("\n")).replaceAll("");
		value = unescape(value).replace('\u00a0', ' ').replace("\r", "");
		// TourAPI는 목록의 줄바꿈을 빼고 보내는 일이 많다. 항목 표시 앞에서 줄만 바꾼다(글자는 바꾸지 않는다).
		value = ITEM.matcher(value).replaceAll("\n");
		// 줄마다 앞뒤 공백을 지우고, 이어진 공백은 하나로, 빈 줄은 없앤다.
		StringBuilder lines = new StringBuilder();
		for (String line : value.split("\n")) {
			String trimmed = line.replaceAll("[ \\t]+", " ").trim();
			if (!trimmed.isEmpty()) {
				lines.append(lines.isEmpty() ? "" : "\n").append(trimmed);
			}
		}
		return lines.isEmpty() ? null : lines.toString();
	}

	/** 표준데이터 2종의 구분 기호 '+'를 쉼표로 바꾼 문장(휴무, 축제 장소·내용). docs/data.md '상세 값 꺼내기'. */
	public static String commaList(String text) {
		if (text == null) {
			return null;
		}
		return plain(text.replaceAll("\\s*\\+\\s*", ", ").replaceAll("^(, )+|(, )+$", ""));
	}

	/** 표준데이터 2종의 '+'를 괄호 밖에서는 줄바꿈, 괄호 안에서는 쉼표로 바꾼 문장(교통, 기타 요금). */
	public static String plusLines(String text) {
		if (text == null) {
			return null;
		}
		StringBuilder out = new StringBuilder();
		int depth = 0;
		for (int i = 0; i < text.length(); i++) {
			char c = text.charAt(i);
			if (c == '(' || c == '[') {
				depth++;
			} else if ((c == ')' || c == ']') && depth > 0) {
				depth--;
			}
			if (c == '+') {
				// 앞의 공백을 지우고 뒤의 공백은 건너뛴다.
				while (!out.isEmpty() && out.charAt(out.length() - 1) == ' ') {
					out.setLength(out.length() - 1);
				}
				out.append(depth > 0 ? ", " : "\n");
				while (i + 1 < text.length() && text.charAt(i + 1) == ' ') {
					i++;
				}
			} else {
				out.append(c);
			}
		}
		return plain(out.toString());
	}

	/** 기호 표기를 글자로 되돌린다. 원천이 한 번 더 감싼 것(&amp;amp;lt;)도 풀리도록 &amp;amp;를 먼저 푼다. */
	static String unescape(String text) {
		String value = text.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'")
				.replace("&nbsp;", " ").replace("&times;", "×").replace("&middot;", "·").replace("&lsaquo;", "‹").replace("&rsaquo;", "›").replace("&lsquo;", "‘").replace("&rsquo;", "’")
				.replace("&ldquo;", "“").replace("&rdquo;", "”").replace("&hellip;", "…").replace("&ndash;", "–").replace("&mdash;", "—").replace("&deg;", "°");
		// 글자 뒤에 붙는 악센트 부호를 더한 뒤 한 글자로 합친다(E + ́ → É). 그런 글자가 없는 조합은 그대로 둔다.
		value = ACCENTED.matcher(value).replaceAll(match -> {
			String composed = java.text.Normalizer.normalize(match.group(1) + ACCENTS.get(match.group(2)), java.text.Normalizer.Form.NFC);
			return Matcher.quoteReplacement(composed.length() == 1 ? composed : match.group());
		});
		Matcher numeric = NUMERIC.matcher(value);
		return numeric.replaceAll(match -> {
			int code = Integer.parseInt(match.group(1));
			return Character.isValidCodePoint(code) && code >= 32 ? Matcher.quoteReplacement(Character.toString(code)) : "";
		});
	}

	/** 값 안의 첫 http(s) 주소. 주소 바로 뒤에 붙어 온 말은 뗀다. 스킴이 빠진 주소 하나만 온 값은 http://를 붙인다. 주소가 없으면 null. */
	public static String url(String text) {
		if (text == null || text.isBlank()) {
			return null;
		}
		Matcher url = URL.matcher(text);
		if (url.find()) {
			String found = unescape(url.group());
			// 사용자 정보가 붙은 주소(user:pass@host)는 다른 곳으로 속여 보내는 데 쓰이므로 받지 않는다.
			String authority = found.replaceFirst("(?i)^https?://", "").split("[/?#]", 2)[0];
			if (authority.contains("@")) {
				return null;
			}
			Matcher glued = GLUED.matcher(authority);
			return glued.matches() ? found.substring(0, found.indexOf(authority)) + glued.group(1) : found;
		}
		String trimmed = text.trim();
		return BARE.matcher(trimmed).matches() ? "http://" + trimmed : null;
	}

}
