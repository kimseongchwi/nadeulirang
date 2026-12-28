package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Hiding.Reason;

class HidingTest {

	private static final LocalDate END = LocalDate.of(2026, 5, 10);
	private static final LocalDate DAY = LocalDate.of(2026, 11, 10);

	@Test
	void 끝난_지_여섯_달이_되는_날부터_숨긴다() {
		assertThat(Hiding.hidesOn(Kind.FESTIVAL, END)).isEqualTo(DAY);
		assertThat(Hiding.of(false, null, Kind.FESTIVAL, END, DAY.minusDays(1))).isNull();
		assertThat(Hiding.of(false, null, Kind.FESTIVAL, END, DAY)).isEqualTo(Reason.EXPIRED);
	}

	@Test
	void 달의_날수가_모자라면_그_달_말일이다() {
		assertThat(Hiding.hidesOn(Kind.EXHIBITION, LocalDate.of(2026, 8, 31))).isEqualTo(LocalDate.of(2027, 2, 28));
	}

	@Test
	void 늘_여는_곳과_종료일을_모르는_곳은_저절로_숨기지_않는다() {
		assertThat(Hiding.of(false, null, Kind.MUSEUM, END, DAY)).isNull();
		assertThat(Hiding.of(false, null, Kind.CULTURAL_SITE, END, DAY)).isNull();
		assertThat(Hiding.of(false, null, Kind.FESTIVAL, null, DAY)).isNull();
	}

	@Test
	void 관리자가_정한_값이_여섯_달_규칙보다_앞선다() {
		assertThat(Hiding.of(false, "SHOW", Kind.FESTIVAL, END, DAY)).isNull();
		assertThat(Hiding.of(false, "HIDE", Kind.MUSEUM, null, DAY)).isEqualTo(Reason.ADMIN);
	}

	@Test
	void 원천의_비표출은_관리자도_풀지_못한다() {
		assertThat(Hiding.of(true, "SHOW", Kind.FESTIVAL, END, DAY)).isEqualTo(Reason.SOURCE);
	}

}
