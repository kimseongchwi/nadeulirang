package com.nadeulirang.admin;

import java.time.OffsetDateTime;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.nadeulirang.admin.AdminStore.User;

/** 로그인한 본인의 정보·로그아웃·탈퇴(/api/me). 관리자가 아니어도 쓴다. 로그인하지 않았으면 AdminGuard가 401로 막는다. */
@RestController
class MeController {

	record Me(long kakaoId, boolean admin, OffsetDateTime createdAt, OffsetDateTime lastLoginAt) {
	}

	private final AdminStore store;

	MeController(AdminStore store) {
		this.store = store;
	}

	@GetMapping("/api/me")
	Me me(@RequestAttribute(AdminGuard.USER_ID) long me) {
		User user = store.user(me).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
		return new Me(user.kakaoId(), user.admin(), user.createdAt(), user.lastLoginAt());
	}

	@PostMapping("/api/me/logout")
	void logout(@RequestHeader(AdminGuard.HEADER) String token) {
		store.logout(AdminRules.hash(token));
	}

	/** 탈퇴한다. 관리자는 막는다. 관리 화면에 들어올 사람이 없어지지 않게, 다른 관리자가 권한을 내린 뒤에 할 수 있다. */
	@PostMapping("/api/me/withdraw")
	void withdraw(@RequestAttribute(AdminGuard.USER_ID) long me) {
		if (!store.withdraw(me)) {
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
	}

}
