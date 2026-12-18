package com.nadeulirang.collect;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * TourAPI에 HTTP 요청을 보낸다. 응답 본문(글자)만 돌려주고, 해석은 {@link TourApiResponse}가 한다.
 *
 * 선택(docs/data.md '요청 제한'): 연결 10초, 요청 20초, 본문 2MB까지, 리다이렉트는 따르지 않는다.
 * 실패하면 주소나 원문 없이 코드만 담은 {@link SourceException}을 던진다. 주소에 인증키가 들어 있기 때문이다.
 */
@Component
public class TourApiClient {

	private static final String BASE = "https://apis.data.go.kr/B551011/KorService2/";
	private static final int MAX_BODY = 2 * 1024 * 1024;

	private final String key;
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
			.followRedirects(HttpClient.Redirect.NEVER).build();

	public TourApiClient(@Value("${DATA_GO_KR_SERVICE_KEY:}") String key) {
		this.key = key.trim();
	}

	/** @param params 키와 공통 파라미터를 뺀 조건. 값은 여기서 URL 인코딩한다. */
	public String get(String operation, Map<String, String> params) {
		if (key.isEmpty()) {
			throw new SourceException("NO_KEY");
		}
		// 이미 %XX가 들어 있으면 Encoding 키다. 한 번 더 인코딩하면 틀린 키가 되므로 거부한다.
		if (key.matches(".*%[0-9A-Fa-f]{2}.*")) {
			throw new SourceException("ENCODED_KEY");
		}
		StringBuilder url = new StringBuilder(BASE).append(operation).append("?serviceKey=").append(encode(key))
				.append("&MobileOS=WEB&MobileApp=nadeulirang&_type=json");
		params.forEach((name, value) -> url.append('&').append(name).append('=').append(encode(value)));
		HttpRequest request = HttpRequest.newBuilder(URI.create(url.toString())).timeout(Duration.ofSeconds(20)).GET().build();
		try {
			HttpResponse<InputStream> response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
			try (InputStream in = response.body()) {
				if (response.statusCode() != 200) {
					throw new SourceException("HTTP_" + response.statusCode());
				}
				byte[] body = in.readNBytes(MAX_BODY + 1);
				if (body.length > MAX_BODY) {
					throw new SourceException("TOO_LARGE");
				}
				return new String(body, StandardCharsets.UTF_8);
			}
		}
		catch (HttpTimeoutException e) {
			throw new SourceException("TIMEOUT");
		}
		catch (IOException e) {
			// 예외 메시지에는 주소가 들어 있을 수 있어서 싣지 않는다.
			throw new SourceException("IO");
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new SourceException("INTERRUPTED");
		}
	}

	private static String encode(String value) {
		return URLEncoder.encode(value, StandardCharsets.UTF_8);
	}

}
