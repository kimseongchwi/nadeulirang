package com.nadeulirang.health;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 서버와 DB가 살아 있는지 알려 주는 API.
 *
 * 문제: 웹·서버·DB 세 가지를 따로 띄우므로, 어디가 꺼졌는지 한 번에 알 방법이 필요하다.
 * 흐름: 웹이 GET /api/health를 부른다 → 서버가 DB에 "select 1"을 보낸다 → 결과를 JSON으로 돌려준다.
 * 선택: DB가 꺼져 있어도 서버는 200으로 답하고 db=false로 알린다. 서버가 꺼진 것과 구분하기 위해서다.
 */
@RestController
public class HealthController {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final JdbcClient jdbcClient;

	public HealthController(JdbcClient jdbcClient) {
		this.jdbcClient = jdbcClient;
	}

	@GetMapping("/api/health")
	public Health health() {
		String time = ZonedDateTime.now(SEOUL).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
		return new Health("ok", isDbUp(), time);
	}

	private boolean isDbUp() {
		try {
			Integer one = jdbcClient.sql("select 1").query(Integer.class).single();
			return one != null && one == 1;
		}
		catch (DataAccessException e) {
			// 접속 실패 사유(주소·계정)는 응답에 싣지 않는다.
			return false;
		}
	}

	/** 응답 모양: {"status":"ok","db":true,"time":"2026-12-16T20:00:00+09:00"} */
	public record Health(String status, boolean db, String time) {
	}

}
