package com.nadeulirang.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;

import org.junit.jupiter.api.Test;

/** 관리자 로그인의 규칙. DB와 카카오 없이 돈다. */
class AdminRulesTest {

	@Test
	void 처음_로그인한_사람이_관리자가_되는_것은_내_PC에서만이다() {
		assertThat(AdminRules.firstBecomesAdmin("http://localhost:3000")).isTrue();
		assertThat(AdminRules.firstBecomesAdmin("https://nadeulirang.com")).isFalse();
		assertThat(AdminRules.firstBecomesAdmin("https://localhost.example.com")).isFalse();
		assertThat(AdminRules.firstBecomesAdmin("")).isFalse();
		assertThat(AdminRules.firstBecomesAdmin("http://a b")).isFalse();
	}

	@Test
	void 로그인_표는_매번_다르고_DB에는_표가_아니라_해시를_둔다() {
		String token = AdminRules.newToken();
		assertThat(token).matches("[A-Za-z0-9_-]{43}").isNotEqualTo(AdminRules.newToken());
		assertThat(AdminRules.hash(token)).matches("[0-9a-f]{64}").isEqualTo(AdminRules.hash(token)).doesNotContain(token);
	}

	@Test
	void 기기_이름은_운영체제와_브라우저만_남긴다() {
		assertThat(AdminRules.device("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36"))
				.isEqualTo("Windows · Chrome");
		assertThat(AdminRules.device("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0"))
				.isEqualTo("Windows · Edge");
		assertThat(AdminRules.device("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"))
				.isEqualTo("Android · Chrome");
		assertThat(AdminRules.device("Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36"))
				.isEqualTo("Android · 삼성 인터넷");
		assertThat(AdminRules.device("Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"))
				.isEqualTo("iPhone · Safari");
	}

	@Test
	void 모르는_기기는_미확인이다() {
		assertThat(AdminRules.device(null)).isEqualTo("미확인");
		assertThat(AdminRules.device("curl/8.9")).isEqualTo("미확인");
	}

	@Test
	void 카카오_로그인_주소에는_필요한_값만_싣는다() {
		URI url = KakaoLogin.authorizeUrl("https://kauth.kakao.com", "키 &", "http://localhost:3000/admin/login/callback", "abc", false);
		assertThat(url).hasToString("https://kauth.kakao.com/oauth/authorize?response_type=code&client_id=%ED%82%A4+%26"
				+ "&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fadmin%2Flogin%2Fcallback&state=abc");
		assertThat(KakaoLogin.authorizeUrl("https://kauth.kakao.com", "k", "http://localhost:3000/a", "abc", true).getQuery())
				.endsWith("&prompt=select_account");
	}

	@Test
	void 카카오_응답에서_회원번호를_읽고_없으면_실패다() {
		assertThat(KakaoLogin.memberId("{\"id\":1234567890,\"expires_in\":7199,\"app_id\":1}")).isEqualTo(1234567890L);
		assertThatThrownBy(() -> KakaoLogin.memberId("{\"code\":-401}")).isInstanceOf(KakaoLogin.KakaoException.class);
		assertThatThrownBy(() -> KakaoLogin.memberId("<html>")).isInstanceOf(KakaoLogin.KakaoException.class);
	}

}
