package com.nadeulirang.admin;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;

/** 관리자 로그인의 규칙. DB도 네트워크도 쓰지 않는 순수 함수다. */
final class AdminRules {

	/** 로그인이 이어지는 기간. 지나면 다시 로그인한다. */
	static final Duration SESSION = Duration.ofDays(14);

	/** 로그인 이력을 두는 기간. */
	static final Duration HISTORY = Duration.ofDays(90);

	static final String UNKNOWN_DEVICE = "미확인";

	private static final SecureRandom RANDOM = new SecureRandom();

	private AdminRules() {
	}

	/**
	 * 관리자가 아직 없을 때 처음 로그인한 사람을 관리자로 삼아도 되는 곳인가. 내 PC(localhost)에서 열 때만 그렇다.
	 * 공개 주소에서는 아무나 먼저 로그인할 수 있어 하지 않는다. 그때는 PC의 DB를 옮기며 관리자도 함께 간다.
	 */
	static boolean firstBecomesAdmin(String siteUrl) {
		try {
			return "localhost".equals(URI.create(siteUrl.trim()).getHost());
		}
		catch (IllegalArgumentException e) {
			return false;
		}
	}

	/** 쿠키에 넣을 표. 짐작할 수 없는 32바이트다. */
	static String newToken() {
		byte[] bytes = new byte[32];
		RANDOM.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	static String hash(String token) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/** User-Agent → "Windows · Chrome". 원문은 저장하지 않는다. 다른 브라우저도 Chrome·Safari를 함께 적어서 좁은 이름부터 본다. */
	static String device(String userAgent) {
		String ua = userAgent == null ? "" : userAgent;
		String os = ua.contains("Android") ? "Android" : ua.contains("iPhone") ? "iPhone" : ua.contains("iPad") ? "iPad"
				: ua.contains("Windows") ? "Windows" : ua.contains("Mac OS X") ? "Mac" : ua.contains("Linux") ? "Linux" : null;
		String browser = ua.contains("Edg") ? "Edge" : ua.contains("SamsungBrowser") ? "삼성 인터넷" : ua.contains("Whale") ? "웨일"
				: ua.contains("Firefox") || ua.contains("FxiOS") ? "Firefox" : ua.contains("Chrome") || ua.contains("CriOS") ? "Chrome"
						: ua.contains("Safari") ? "Safari" : null;
		if (os == null) {
			return browser == null ? UNKNOWN_DEVICE : browser;
		}
		return browser == null ? os : os + " · " + browser;
	}

}
