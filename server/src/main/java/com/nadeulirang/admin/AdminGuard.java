package com.nadeulirang.admin;

import java.time.OffsetDateTime;
import java.util.Optional;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import com.nadeulirang.admin.AdminStore.Session;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 로그인이 필요한 API의 문지기. 관리자 API(/api/admin/**)는 관리자만, 본인 API(/api/me/**)는 로그인한 사람이면 지난다.
 * 로그인하지 않았으면 401, 로그인했지만 관리자가 아니면 403으로 컨트롤러까지 가지 않고 끝낸다.
 *
 * 흐름: 웹 서버가 쿠키의 표를 X-Admin-Session으로 넘긴다 → 해시로 로그인된 기기를 찾는다 → 그 사람이 지금도 관리자인지 본다.
 * 선택: 새 관리자 API를 만들 때 확인을 빠뜨리지 않도록 주소 전체를 막고, 로그인(/api/admin/login/**)만 연다.
 *       관리자인지를 요청마다 DB에서 보므로, 권한을 빼면 남아 있던 로그인도 바로 막힌다.
 */
@Configuration
class AdminGuard implements WebMvcConfigurer, HandlerInterceptor {

	static final String HEADER = "X-Admin-Session";

	/** 컨트롤러가 누구의 요청인지 알 때 쓰는 요청 속성. */
	static final String USER_ID = "adminUserId";
	static final String SESSION_ID = "adminSessionId";

	private final AdminStore store;

	AdminGuard(AdminStore store) {
		this.store = store;
	}

	@Override
	public void addInterceptors(InterceptorRegistry registry) {
		registry.addInterceptor(this).addPathPatterns("/api/admin/**", "/api/me", "/api/me/**").excludePathPatterns("/api/admin/login/**");
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
		String token = request.getHeader(HEADER);
		OffsetDateTime now = OffsetDateTime.now();
		Optional<Session> session = token == null || token.isBlank() ? Optional.empty()
				: store.session(AdminRules.hash(token), now);
		if (session.isEmpty()) {
			response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
			return false;
		}
		// 본인 API로 확인된 것만 풀어 준다. 새 주소가 생기거나 모르는 모양이면 관리자만 지난다.
		boolean mine = handler instanceof HandlerMethod method && method.getBeanType() == MeController.class;
		if (!mine && !session.get().admin()) {
			response.setStatus(HttpServletResponse.SC_FORBIDDEN);
			return false;
		}
		store.touch(session.get().id(), now);
		request.setAttribute(USER_ID, session.get().userId());
		request.setAttribute(SESSION_ID, session.get().id());
		return true;
	}

}
