package com.nadeulirang.collect;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 표준데이터(api.data.go.kr/openapi)에 요청을 보낸다. 응답 본문(글자)만 돌려주고, 해석은 {@link StandardResponse}가 한다.
 * TourAPI와 호스트가 다르고(apis가 아니라 api), 공통 파라미터는 type=json 하나다.
 */
@Component
public class StandardClient {

	private static final String BASE = "https://api.data.go.kr/openapi/";

	private final String key;

	public StandardClient(@Value("${DATA_GO_KR_SERVICE_KEY:}") String key) {
		this.key = key.trim();
	}

	/**
	 * @param dataset 주소의 마지막 마디(tn_pubr_public_museum_artgr_info_api 등)
	 * @param params 키와 type을 뺀 조건
	 */
	public String get(String dataset, Map<String, String> params) {
		Map<String, String> all = new LinkedHashMap<>();
		all.put("type", "json");
		all.putAll(params);
		return SourceHttp.get(BASE + dataset, key, all);
	}

}
