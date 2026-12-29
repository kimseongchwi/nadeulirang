package com.nadeulirang.admin;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** 로그인이 쓰는 DB 접근. 테이블 뜻은 db/migration/V4__login.sql의 주석에 있다. */
@Repository
class AdminStore {

	/** 로그인된 기기 하나와 그 주인, 주인이 관리자인지. */
	record Session(long id, long userId, boolean admin) {
	}

	record User(long id, long kakaoId, boolean admin, OffsetDateTime createdAt, OffsetDateTime lastLoginAt) {
	}

	record Login(long id, OffsetDateTime at, long userId, long kakaoId, String device, String outcome) {
	}

	record Device(long id, String device, OffsetDateTime createdAt, OffsetDateTime lastUsedAt) {
	}

	private final JdbcClient jdbc;

	AdminStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * 로그인을 남긴다: 사용자(처음이면 만든다), 이력, 로그인된 기기. 지난 기기와 오래된 이력도 이때 지운다.
	 * forAdmin은 관리 화면에서 시작한 로그인인가다. 관리자가 아니면 이력에 막힘으로 남는다(로그인은 되지만 관리 화면에는 못 들어간다).
	 * firstBecomesAdmin이면 관리자가 한 명도 없을 때 이 사람이 관리자가 된다.
	 * @return 관리자인가
	 */
	@Transactional
	boolean login(long kakaoId, String tokenHash, String device, OffsetDateTime now, boolean firstBecomesAdmin, boolean forAdmin) {
		clean(now);
		long userId = jdbc.sql("""
				insert into app_user (kakao_id, created_at, last_login_at) values (:kakaoId, :now, :now)
				on conflict (kakao_id) do update set last_login_at = excluded.last_login_at returning id""")
				.param("kakaoId", kakaoId).param("now", now).query(Long.class).single();
		if (firstBecomesAdmin) {
			jdbc.sql("update app_user set role = 'ADMIN' where id = :id and not exists (select 1 from app_user where role = 'ADMIN')")
					.param("id", userId).update();
		}
		boolean admin = jdbc.sql("select role = 'ADMIN' from app_user where id = :id").param("id", userId).query(Boolean.class).single();
		event(userId, device, admin || !forAdmin ? "OK" : "BLOCKED", now);
		jdbc.sql("""
				insert into login_session (token_hash, user_id, device, created_at, last_used_at, expires_at)
				values (:hash, :userId, :device, :now, :now, :expires)""")
				.param("hash", tokenHash).param("userId", userId).param("device", device).param("now", now)
				.param("expires", now.plus(AdminRules.SESSION)).update();
		return admin;
	}

	/** 이 표로 로그인된 기기와, 그 주인이 지금 관리자인지. */
	Optional<Session> session(String tokenHash, OffsetDateTime now) {
		return jdbc.sql("""
				select s.id, s.user_id, u.role = 'ADMIN' as admin from login_session s join app_user u on u.id = s.user_id
				where s.token_hash = :hash and s.expires_at > :now""")
				.param("hash", tokenHash).param("now", now).query(Session.class).optional();
	}

	/** 마지막으로 쓴 시각. 화면을 열 때마다 적지 않고 1분에 한 번만 적는다. */
	void touch(long sessionId, OffsetDateTime now) {
		jdbc.sql("update login_session set last_used_at = :now where id = :id and last_used_at < :before")
				.param("now", now).param("id", sessionId).param("before", now.minusMinutes(1)).update();
	}

	void logout(String tokenHash) {
		jdbc.sql("delete from login_session where token_hash = :hash").param("hash", tokenHash).update();
	}

	List<User> users() {
		return jdbc.sql("select id, kakao_id, role = 'ADMIN' as admin, created_at, last_login_at from app_user order by role, last_login_at desc")
				.query(User.class).list();
	}

	Optional<User> user(long id) {
		return jdbc.sql("select id, kakao_id, role = 'ADMIN' as admin, created_at, last_login_at from app_user where id = :id")
				.param("id", id).query(User.class).optional();
	}

	/** 로그인 이력(90일). userId가 있으면 그 사람 것만. 새것부터 200건까지다. */
	List<Login> logins(Long userId) {
		return jdbc.sql("""
				select e.id, e.at, e.user_id, u.kakao_id, e.device, e.outcome from login_event e join app_user u on u.id = e.user_id
				where cast(:userId as bigint) is null or e.user_id = :userId order by e.at desc, e.id desc limit 200""")
				.param("userId", userId).query(Login.class).list();
	}

	List<Device> devices(long userId, OffsetDateTime now) {
		return jdbc.sql("""
				select id, device, created_at, last_used_at from login_session where user_id = :userId and expires_at > :now
				order by last_used_at desc""").param("userId", userId).param("now", now).query(Device.class).list();
	}

	/** 기기 하나를 로그아웃한다. @return 그 사람의 기기가 있었는가 */
	boolean logoutDevice(long userId, long sessionId) {
		return jdbc.sql("delete from login_session where id = :id and user_id = :userId").param("id", sessionId).param("userId", userId)
				.update() == 1;
	}

	/** 권한을 바꾼다. 관리자에서 내리면 로그인된 기기도 지운다. @return 그런 사용자가 있는가 */
	@Transactional
	boolean changeRole(long userId, boolean admin) {
		if (!admin) {
			jdbc.sql("delete from login_session where user_id = :id").param("id", userId).update();
		}
		return jdbc.sql("update app_user set role = :role where id = :id").param("role", admin ? "ADMIN" : "USER").param("id", userId)
				.update() == 1;
	}

	/**
	 * 탈퇴: 사용자를 지운다. 로그인된 기기·로그인 이력·북마크도 함께 지워진다(on delete cascade).
	 * @return 지웠는가. 관리자면 지우지 않는다
	 */
	boolean withdraw(long userId) {
		return jdbc.sql("delete from app_user where id = :id and role <> 'ADMIN'").param("id", userId).update() == 1;
	}

	private void event(long userId, String device, String outcome, OffsetDateTime now) {
		jdbc.sql("insert into login_event (at, user_id, device, outcome) values (:now, :userId, :device, :outcome)")
				.param("now", now).param("userId", userId).param("device", device).param("outcome", outcome).update();
	}

	private void clean(OffsetDateTime now) {
		jdbc.sql("delete from login_session where expires_at <= :now").param("now", now).update();
		jdbc.sql("delete from login_event where at < :before").param("before", now.minus(AdminRules.HISTORY)).update();
	}

}
