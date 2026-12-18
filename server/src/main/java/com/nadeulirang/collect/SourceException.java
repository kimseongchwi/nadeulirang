package com.nadeulirang.collect;

import java.util.Set;

/**
 * 원천 호출이 실패했다는 예외. 응답 원문이나 주소는 싣지 않고 코드만 싣는다(키가 섞여 나가지 않게).
 *
 * code는 data.go.kr 오류 코드("22" 등)이거나 우리가 붙인 이름이다: TIMEOUT, HTTP_500, INVALID(모양이 어긋남), TOO_LARGE.
 */
public class SourceException extends RuntimeException {

	// 20 접근 거부, 22 하루 한도 초과, 30 등록되지 않은 키, 31 기간 만료: 사람이 확인할 때까지 그 원천을 멈춘다.
	private static final Set<String> STOPS_SOURCE = Set.of("20", "22", "30", "31");

	private final String code;

	public SourceException(String code) {
		super("원천 오류 " + code);
		this.code = code;
	}

	public String code() {
		return code;
	}

	/** 다음 실행에서도 부르면 안 되는 오류인가. */
	public boolean stopsSource() {
		return STOPS_SOURCE.contains(code);
	}

	/** 이번 실행을 여기서 끝내야 하는 오류인가. 23(초당 한도)은 이번만 멈추고 다음 실행으로 넘긴다. */
	public boolean stopsRun() {
		return stopsSource() || "23".equals(code);
	}

}
