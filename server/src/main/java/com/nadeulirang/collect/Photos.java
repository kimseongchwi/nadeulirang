package com.nadeulirang.collect;

import java.util.regex.Pattern;

/**
 * 사진 규칙(docs/data.md '사진'). 공공누리 제1유형이고 한국관광공사 사진 주소 형식일 때만 주소를 쓴다. 파일은 받지 않는다.
 */
public final class Photos {

	private static final Pattern URL = Pattern.compile(
			"^https?://tong\\.visitkorea\\.or\\.kr/cms/resource/[0-9]+/[0-9]+_image[0-9]+_[0-9]+\\.(jpg|jpeg|png)$",
			Pattern.CASE_INSENSITIVE);

	private Photos() {
	}

	/**
	 * @param existing 지금 저장된 사진 주소(없으면 null)
	 * @return 쓸 주소(https). 쓰면 안 되면 null
	 */
	public static String merge(String existing, String url, String type) {
		// 유형이나 주소가 비어 온 응답은 '모름'이다. 허락으로도, 금지로도 보지 않고 기존 사진을 둔다.
		if (type == null || type.isBlank() || url == null || url.isBlank()) {
			return existing;
		}
		// 유형이 명시적으로 제1유형이 아니면(Type3 등) 사진을 끈다.
		if (!"Type1".equals(type.trim()) || !URL.matcher(url.trim()).matches()) {
			return null;
		}
		return url.trim().replaceFirst("(?i)^http://", "https://");
	}

}
