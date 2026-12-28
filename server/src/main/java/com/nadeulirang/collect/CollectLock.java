package com.nadeulirang.collect;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.Optional;

import javax.sql.DataSource;

import org.springframework.stereotype.Component;

/**
 * 수집이 동시에 둘 돌지 않게 하는 자물쇠. 관리자의 '수집 시작'(웹 서버)과 예약·명령(따로 켜는 프로그램)이 함께 쓴다.
 *
 * 문제: 둘은 다른 프로그램이라 Java의 synchronized로는 서로를 모른다. 겹치면 1초 간격과 24시간 상한이 어긋난다.
 * 선택: PostgreSQL의 자문 잠금(advisory lock)을 쓴다. 연결에 붙어 있어서 프로그램이 갑자기 꺼져도 저절로 풀린다. 그래서 끝날 때까지 연결 하나를 쥔다.
 */
@Component
public class CollectLock {

	/** 이 프로젝트의 수집을 뜻하는 정해 둔 수. */
	private static final long KEY = 20261228L;

	private final DataSource dataSource;

	public CollectLock(DataSource dataSource) {
		this.dataSource = dataSource;
	}

	/** 쥔 자물쇠. 닫으면 풀린다. */
	public interface Held extends AutoCloseable {
		@Override
		void close();
	}

	/** @return 다른 수집이 돌고 있으면 빈 값 */
	public Optional<Held> tryAcquire() {
		try {
			Connection connection = dataSource.getConnection();
			boolean locked = false;
			try {
				locked = ask(connection, "select pg_try_advisory_lock(" + KEY + ")");
			}
			finally {
				if (!locked) {
					connection.close();
				}
			}
			return locked ? Optional.of(() -> release(connection)) : Optional.empty();
		}
		catch (SQLException e) {
			throw new IllegalStateException("수집 자물쇠를 확인하지 못했다", e);
		}
	}

	/** 다른 수집이 끝나기를 기다린다. @return 기다려도 끝나지 않으면 빈 값 */
	public Optional<Held> acquire(Duration atMost) throws InterruptedException {
		long until = System.nanoTime() + atMost.toNanos();
		while (true) {
			Optional<Held> held = tryAcquire();
			if (held.isPresent() || System.nanoTime() > until) {
				return held;
			}
			Thread.sleep(5000);
		}
	}

	private static void release(Connection connection) {
		// 연결을 돌려주기만 하면 끊기지 않아 잠금이 남는다. 먼저 푼다.
		try (connection) {
			ask(connection, "select pg_advisory_unlock(" + KEY + ")");
		}
		catch (SQLException e) {
			// 연결이 끊긴 것이면 잠금도 함께 풀렸다.
		}
	}

	private static boolean ask(Connection connection, String sql) throws SQLException {
		try (Statement statement = connection.createStatement(); ResultSet row = statement.executeQuery(sql)) {
			return row.next() && row.getBoolean(1);
		}
	}

}
