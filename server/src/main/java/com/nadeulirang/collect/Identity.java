package com.nadeulirang.collect;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * 고정 ID가 없는 표준 원천(축제·박물관)의 행을 같은 대상끼리 묶는 열쇠(docs/data.md '식별과 중복').
 * TourAPI는 contentid가 그대로 식별자라서 이 클래스를 쓰지 않는다.
 *
 * 선택: 이름·주소·운영기관이 모두 같아야 같은 대상이다. 주소나 기관이 없으면 추측해 합치지 않고 행마다 따로 둔다.
 */
public final class Identity {

	private Identity() {
	}

	/** 괄호 묶음과 공백을 지운다. 건물 번호는 남는다("대동로 1"과 "대동로 11"은 다르다). */
	public static String normalize(String text) {
		return text == null ? "" : text.replaceAll("\\([^)]*\\)", "").replaceAll("\\s+", "");
	}

	public static String museumKey(String name, String roadAddress, String lotAddress, String institution, String rawRow) {
		String address = normalize(roadAddress).isEmpty() ? normalize(lotAddress) : normalize(roadAddress);
		if (address.isEmpty() || normalize(institution).isEmpty()) {
			return "unresolved:" + sha256(rawRow);
		}
		return String.join("|", normalize(name), address, normalize(institution));
	}

	/** 축제는 시작일·종료일·장소까지 넣어서 해마다 다른 회차가 되게 한다. */
	public static String festivalKey(String name, String roadAddress, String lotAddress, String institution, String start,
			String end, String place, String rawRow) {
		String base = museumKey(name, roadAddress, lotAddress, institution, rawRow);
		if (base.startsWith("unresolved:")) {
			return base;
		}
		return String.join("|", base, normalize(start), normalize(end), normalize(place));
	}

	public static String sha256(String text) {
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256").digest((text == null ? "" : text).getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(hash);
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

}
