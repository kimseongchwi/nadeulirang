package com.nadeulirang.admin;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.nadeulirang.admin.AdminStore.Device;
import com.nadeulirang.admin.AdminStore.Login;
import com.nadeulirang.admin.AdminStore.User;
import com.nadeulirang.admin.KakaoLogin.KakaoException;

/**
 * 로그인(앱과 관리 화면이 함께 쓴다)과 사용자의 권한. 로그인한 본인의 일은 MeController에 있다. 웹 서버(Next.js)만 부른다. 브라우저의 쿠키는 웹 서버가 다루고 여기서는 표만 주고받는다.
 *
 * 흐름: login/start가 카카오 주소를 준다 → 브라우저가 카카오에서 로그인하고 code를 받아 온다 → login이 code를 회원번호로 바꾼다
 *       → 누구에게나 로그인 표를 준다. 관리 화면에 들어갈 수 있는지는 요청마다 AdminGuard가 본다.
 */
@RestController
class AdminController {

	record LoginResult(String token, long maxAgeSeconds, boolean admin) {
	}

	/** forAdmin은 관리 화면에서 시작한 로그인인가. */
	record LoginRequest(String code, String userAgent, Boolean forAdmin) {
	}

	record Users(long me, List<User> items) {
	}

	/** thisDevice는 지금 보고 있는 기기의 번호다(본인을 볼 때 표시한다). */
	record UserDetail(long me, long thisDevice, User user, List<Device> devices, List<Login> logins) {
	}

	record RoleRequest(boolean admin) {
	}

	private static final Logger log = LoggerFactory.getLogger(AdminController.class);

	private final KakaoLogin kakao;
	private final AdminStore store;
	private final boolean firstBecomesAdmin;

	AdminController(KakaoLogin kakao, AdminStore store, @Value("${SITE_URL:http://localhost:3000}") String siteUrl) {
		this.kakao = kakao;
		this.store = store;
		this.firstBecomesAdmin = AdminRules.firstBecomesAdmin(siteUrl);
	}

	@GetMapping("/api/admin/login/start")
	Map<String, String> start(@RequestParam String state, @RequestParam(defaultValue = "false") boolean switchAccount) {
		requireReady();
		return Map.of("url", kakao.authorizeUrl(state, switchAccount).toString());
	}

	@PostMapping("/api/admin/login/finish")
	LoginResult finish(@RequestBody LoginRequest request) {
		requireReady();
		if (request.code() == null || request.code().isBlank() || request.code().length() > 1000) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		long kakaoId;
		try {
			kakaoId = kakao.memberIdByCode(request.code());
		}
		catch (KakaoException e) {
			log.warn("카카오 로그인 실패: {}", e.getMessage());
			throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);
		}
		String token = AdminRules.newToken();
		boolean admin = store.login(kakaoId, AdminRules.hash(token), AdminRules.device(request.userAgent()), OffsetDateTime.now(),
				firstBecomesAdmin, Boolean.TRUE.equals(request.forAdmin()));
		return new LoginResult(token, AdminRules.SESSION.toSeconds(), admin);
	}

	/** 로그인한 적이 있는 사람들. me는 지금 보고 있는 관리자다. */
	@GetMapping("/api/admin/users")
	Users users(@RequestAttribute(AdminGuard.USER_ID) long me) {
		return new Users(me, store.users());
	}

	@GetMapping("/api/admin/users/{id}")
	UserDetail user(@PathVariable long id, @RequestAttribute(AdminGuard.USER_ID) long me,
			@RequestAttribute(AdminGuard.SESSION_ID) long thisDevice) {
		User user = store.user(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
		return new UserDetail(me, thisDevice, user, store.devices(id, OffsetDateTime.now()), store.logins(id));
	}

	@GetMapping("/api/admin/logins")
	List<Login> logins() {
		return store.logins(null);
	}

	@PostMapping("/api/admin/users/{id}/devices/{deviceId}/logout")
	void logoutDevice(@PathVariable long id, @PathVariable long deviceId) {
		if (!store.logoutDevice(id, deviceId)) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}
	}

	/** 관리자로 올리거나 내린다. 자기 권한은 바꾸지 못한다. 그래야 관리자가 한 명도 없게 되지 않는다. */
	@PostMapping("/api/admin/users/{id}/role")
	void changeRole(@PathVariable long id, @RequestBody RoleRequest request, @RequestAttribute(AdminGuard.USER_ID) long me) {
		if (id == me) {
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
		if (!store.changeRole(id, request.admin())) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}
	}

	private void requireReady() {
		if (!kakao.ready()) {
			throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
		}
	}

}
