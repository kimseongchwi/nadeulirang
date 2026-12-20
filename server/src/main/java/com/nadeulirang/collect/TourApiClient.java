package com.nadeulirang.collect;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * TourAPI에 요청을 보낸다. 응답 본문(글자)만 돌려주고, 해석은 {@link TourApiResponse}가 한다.
 * 실제 HTTP 요청과 제한(시간·크기)은 {@link SourceHttp}에 있다.
 */
@Component
public class TourApiClient {

	private static final String BASE = "https://apis.data.go.kr/B551011/KorService2/";

	private final String key;

	public TourApiClient(@Value("${DATA_GO_KR_SERVICE_KEY:}") String key) {
		this.key = key.trim();
	}

	/** @param params 키와 공통 파라미터를 뺀 조건 */
	public String get(String operation, Map<String, String> params) {
		Map<String, String> all = new LinkedHashMap<>();
		all.put("MobileOS", "WEB");
		all.put("MobileApp", "nadeulirang");
		all.put("_type", "json");
		all.putAll(params);
		return SourceHttp.get(BASE + operation, key, all);
	}

}
