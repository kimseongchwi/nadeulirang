package com.nadeulirang.admin;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 카카오 로그인(REST API). 카카오가 준 인가 코드를 회원번호로 바꾼다.
 *
 * 흐름: 브라우저가 카카오에서 로그인한다 → 카카오가 우리 주소로 code를 붙여 돌려보낸다 → 여기서 code를 토큰으로 바꾸고(/oauth/token)
 *       → 토큰으로 회원번호를 묻는다(/v1/user/access_token_info).
 * 선택: 동의항목을 요청하지 않고, 이름·사진이 함께 오는 사용자 정보 API 대신 회원번호만 오는 토큰 정보 API를 쓴다. 토큰은 저장하지 않는다.
 *       주소와 필드는 공식 문서(https://developers.kakao.com/docs/ko/kakaologin/rest-api, 2026-12-28 확인)를 따랐다.
 *       실패하면 이유의 종류만 남긴다. 응답에는 토큰이, 요청에는 시크릿이 들어 있기 때문이다.
 */
@Component
class KakaoLogin {

	static class KakaoException extends RuntimeException {

		KakaoException(String code) {
			super(code);
		}

	}

	private static final ObjectMapper JSON = new ObjectMapper();
	private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
			.followRedirects(HttpClient.Redirect.NEVER).build();

	private final String key;
	private final String secret;
	private final String redirectUri;
	private final String authHost;
	private final String apiHost;

	KakaoLogin(@Value("${KAKAO_REST_API_KEY:}") String key, @Value("${KAKAO_CLIENT_SECRET:}") String secret,
			@Value("${SITE_URL:http://localhost:3000}") String siteUrl, @Value("${kakao.auth-host:https://kauth.kakao.com}") String authHost,
			@Value("${kakao.api-host:https://kapi.kakao.com}") String apiHost) {
		this.key = key.trim();
		this.secret = secret.trim();
		this.redirectUri = siteUrl.trim().replaceAll("/+$", "") + "/admin/login/callback";
		this.authHost = authHost;
		this.apiHost = apiHost;
	}

	/** 키를 넣었는가. 아니면 로그인 화면이 그렇다고 알린다. */
	boolean ready() {
		return !key.isEmpty();
	}

	/** 브라우저를 보낼 카카오 로그인 주소. switchAccount면 카카오 계정을 고르는 화면부터 연다. */
	URI authorizeUrl(String state, boolean switchAccount) {
		return authorizeUrl(authHost, key, redirectUri, state, switchAccount);
	}

	static URI authorizeUrl(String host, String key, String redirectUri, String state, boolean switchAccount) {
		return URI.create(host + "/oauth/authorize?response_type=code&client_id=" + encode(key) + "&redirect_uri=" + encode(redirectUri)
				+ "&state=" + encode(state) + (switchAccount ? "&prompt=select_account" : ""));
	}

	/** 인가 코드 → 카카오 회원번호. */
	long memberIdByCode(String code) {
		String form = "grant_type=authorization_code&client_id=" + encode(key) + "&redirect_uri=" + encode(redirectUri) + "&code=" + encode(code)
				+ (secret.isEmpty() ? "" : "&client_secret=" + encode(secret));
		String token = read(send(HttpRequest.newBuilder(URI.create(authHost + "/oauth/token"))
				.header("Content-Type", "application/x-www-form-urlencoded;charset=utf-8").POST(BodyPublishers.ofString(form)), "TOKEN"))
				.path("access_token").asString("");
		if (token.isEmpty()) {
			throw new KakaoException("NO_TOKEN");
		}
		return memberId(send(HttpRequest.newBuilder(URI.create(apiHost + "/v1/user/access_token_info"))
				.header("Authorization", "Bearer " + token).GET(), "TOKEN_INFO"));
	}

	static long memberId(String json) {
		JsonNode id = read(json).path("id");
		if (!id.isIntegralNumber() || id.asLong() <= 0) {
			throw new KakaoException("NO_ID");
		}
		return id.asLong();
	}

	private static String send(HttpRequest.Builder request, String step) {
		try {
			HttpResponse<String> response = HTTP.send(request.timeout(Duration.ofSeconds(8)).build(),
					HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (response.statusCode() != 200) {
				throw new KakaoException(step + "_HTTP_" + response.statusCode() + errorCode(response.body()));
			}
			return response.body();
		}
		catch (IOException e) {
			throw new KakaoException(step + "_IO");
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new KakaoException(step + "_INTERRUPTED");
		}
	}

	/** 카카오의 오류 코드(KOE320 등)만 꺼낸다. 설정이 틀렸을 때 무엇이 틀렸는지 기록에서 알 수 있게 한다. */
	private static String errorCode(String body) {
		try {
			String code = read(body).path("error_code").asString("");
			return code.matches("KOE[0-9]{1,4}") ? "_" + code : "";
		}
		catch (KakaoException e) {
			return "";
		}
	}

	private static JsonNode read(String json) {
		try {
			return JSON.readTree(json);
		}
		catch (JacksonException e) {
			throw new KakaoException("NOT_JSON");
		}
	}

	private static String encode(String value) {
		return URLEncoder.encode(value, StandardCharsets.UTF_8);
	}

}
