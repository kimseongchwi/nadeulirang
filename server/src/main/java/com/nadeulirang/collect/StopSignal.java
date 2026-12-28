package com.nadeulirang.collect;

import org.springframework.stereotype.Component;

/**
 * 돌고 있는 수집을 멈춰 달라는 표시. 수집기는 원천을 부르기 직전마다 본다. 이미 보낸 요청의 답은 받아 저장하고 멈춘다.
 * 선택: 스레드를 끊지(interrupt) 않는다. DB에 적는 중에 끊기면 받은 답을 잃거나 오류로 기록되기 때문이다.
 */
@Component
public class StopSignal {

	/** 수집 결과의 stoppedBy에 적히는 까닭. */
	public static final String REASON = "관리자가 멈췄다";

	private volatile boolean requested;

	public void request() {
		requested = true;
	}

	public void clear() {
		requested = false;
	}

	public boolean requested() {
		return requested;
	}

}
