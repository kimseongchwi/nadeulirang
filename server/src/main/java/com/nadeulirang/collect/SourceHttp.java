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

/**
 * data.go.kr 원천에 GET 요청을 보내고 응답 본문(글자)을 돌려준다. TourAPI와 표준데이터가 함께 쓴다.
 *
 * 선택(docs/data.md '요청 제한'): 연결 10초, 요청 20초, 본문 2MB까지, 리다이렉트는 따르지 않는다.
 * 실패하면 주소나 원문 없이 코드만 담은 {@link SourceException}을 던진다. 주소에 인증키가 들어 있기 때문이다.
 */
final class SourceHttp {

	private static final int MAX_BODY = 2 * 1024 * 1024;
	private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
			.followRedirects(HttpClient.Redirect.NEVER).build();

	private SourceHttp() {
	}

	/**
	 * @param address 물음표 앞까지의 주소
	 * @param key 인증키(Decoding 키). 여기서 한 번만 URL 인코딩한다
	 * @param params 키를 뺀 조건. 값은 여기서 URL 인코딩한다
	 */
	static String get(String address, String key, Map<String, String> params) {
		return get(address, key, params, null);
	}

	/** @param accept 받고 싶은 형식(Accept 헤더). 형식을 조건으로 고르는 원천이면 null이다 */
	static String get(String address, String key, Map<String, String> params, String accept) {
		if (key.isEmpty()) {
			throw new SourceException("NO_KEY");
		}
		// 이미 %XX가 들어 있으면 Encoding 키다. 한 번 더 인코딩하면 틀린 키가 되므로 거부한다.
		if (key.matches(".*%[0-9A-Fa-f]{2}.*")) {
			throw new SourceException("ENCODED_KEY");
		}
		StringBuilder url = new StringBuilder(address).append("?serviceKey=").append(encode(key));
		params.forEach((name, value) -> url.append('&').append(name).append('=').append(encode(value)));
		HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url.toString())).timeout(Duration.ofSeconds(20)).GET();
		if (accept != null) {
			builder.header("Accept", accept);
		}
		HttpRequest request = builder.build();
		try {
			HttpResponse<InputStream> response = HTTP.send(request, HttpResponse.BodyHandlers.ofInputStream());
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
