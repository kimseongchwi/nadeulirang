package com.nadeulirang.admin;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.nadeulirang.admin.AdminCollect.Plan;
import com.nadeulirang.collect.StopSignal;

class AdminCollectTest {

	@Test
	void 수집기가_중간에_끝낸_까닭을_화면의_결과로_바꾼다() {
		assertThat(AdminCollect.outcome(null)).isEqualTo("DONE");
		assertThat(AdminCollect.outcome(StopSignal.REASON)).isEqualTo("STOPPED");
		assertThat(AdminCollect.outcome("24시간 호출 상한 800회에 닿았다")).isEqualTo("LIMIT");
		assertThat(AdminCollect.outcome("원천 오류 22")).isEqualTo("ERROR");
	}

	@Test
	void 목록을_끝까지_받을_호출이_없으면_시작하지_않는다() {
		assertThat(new Plan("TOURAPI", 275, 0, 0, 275).enough()).isTrue();
		assertThat(new Plan("TOURAPI", 275, 0, 0, 274).enough()).isFalse();
		// 받은 적이 없어 짐작할 수 없으면 남은 호출이 있기만 하면 된다.
		assertThat(new Plan("TOURAPI", 0, 0, 0, 1).enough()).isTrue();
		assertThat(new Plan("TOURAPI", 0, 0, 0, 0).enough()).isFalse();
	}

}
