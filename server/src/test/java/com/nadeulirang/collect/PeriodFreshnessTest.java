package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Periods.Period;

/** 기간과 신선도 규칙. 사례는 docs/data.md '기간(period)', '신선도'의 표와 경계다. */
class PeriodFreshnessTest {

	private static final LocalDate OCT_5 = LocalDate.of(2026, 10, 5);
	private static final LocalDate OCT_6 = LocalDate.of(2026, 10, 6);

	// ---- 기간 ----

	@Test
	void 오늘은_서울_날짜다() {
		// 서울 2026-10-05 23:59:59 = UTC 14:59:59, 서울 2026-10-06 00:00:00 = UTC 15:00:00
		assertThat(Periods.today(Instant.parse("2026-10-05T14:59:59Z"))).isEqualTo(OCT_5);
		assertThat(Periods.today(Instant.parse("2026-10-05T15:00:00Z"))).isEqualTo(OCT_6);
	}

	@Test
	void 시작일과_종료일을_모두_포함한다() {
		LocalDate oct4 = LocalDate.of(2026, 10, 4);
		LocalDate oct7 = LocalDate.of(2026, 10, 7);
		assertThat(Periods.of(Kind.FESTIVAL, oct4, OCT_5, OCT_5)).isEqualTo(Period.ONGOING);
		assertThat(Periods.of(Kind.FESTIVAL, oct4, OCT_5, OCT_6)).isEqualTo(Period.ENDED);
		assertThat(Periods.of(Kind.EVENT, OCT_6, oct7, OCT_5)).isEqualTo(Period.UPCOMING);
		assertThat(Periods.of(Kind.EVENT, OCT_6, oct7, OCT_6)).isEqualTo(Period.ONGOING);
		assertThat(Periods.of(Kind.EXHIBITION, OCT_5, OCT_5, OCT_5)).isEqualTo(Period.ONGOING);
	}

	@Test
	void 박물관과_문화관광지는_날짜와_상관없이_늘_여는_곳이다() {
		assertThat(Periods.of(Kind.MUSEUM, null, null, OCT_5)).isEqualTo(Period.PERMANENT);
		assertThat(Periods.of(Kind.CULTURAL_SITE, null, null, OCT_5)).isEqualTo(Period.PERMANENT);
		// 날짜가 잘못 딸려 와도 끝난 것으로 보지 않는다.
		assertThat(Periods.of(Kind.MUSEUM, LocalDate.of(2020, 1, 1), LocalDate.of(2020, 1, 2), OCT_5)).isEqualTo(Period.PERMANENT);
	}

	@Test
	void 날짜가_없으면_미확인이다() {
		assertThat(Periods.of(Kind.FESTIVAL, null, null, OCT_5)).isEqualTo(Period.UNKNOWN);
		assertThat(Periods.of(Kind.FESTIVAL, OCT_5, null, OCT_5)).isEqualTo(Period.UNKNOWN);
		assertThat(Periods.of(Kind.FESTIVAL, null, OCT_5, OCT_5)).isEqualTo(Period.UNKNOWN);
		// 종류가 정해지지 않은 것(검토 대기)도 날짜로만 본다.
		assertThat(Periods.of(null, null, null, OCT_5)).isEqualTo(Period.UNKNOWN);
		assertThat(Periods.of(null, OCT_5, OCT_6, OCT_5)).isEqualTo(Period.ONGOING);
	}

	@Test
	void 곧_시작은_내일부터_14일_뒤까지다() {
		assertThat(Periods.startsSoon(OCT_5, OCT_5)).isFalse();
		assertThat(Periods.startsSoon(OCT_6, OCT_5)).isTrue();
		assertThat(Periods.startsSoon(LocalDate.of(2026, 10, 19), OCT_5)).isTrue();
		assertThat(Periods.startsSoon(LocalDate.of(2026, 10, 20), OCT_5)).isFalse();
		assertThat(Periods.startsSoon(null, OCT_5)).isFalse();
	}

	// ---- 신선도 ----

	private static final OffsetDateTime NOW = OffsetDateTime.parse("2026-12-20T12:00:00+09:00");

	@Test
	void 행사는_48시간이_지나면_갱신_지연이다() {
		for (Kind kind : new Kind[] { Kind.FESTIVAL, Kind.EVENT, Kind.EXHIBITION }) {
			assertThat(Freshness.stale(kind, NOW.minusHours(48), NOW)).as("%s 정확히 48시간", kind).isFalse();
			assertThat(Freshness.stale(kind, NOW.minusHours(48).minusSeconds(1), NOW)).as("%s 48시간 1초", kind).isTrue();
		}
	}

	@Test
	void 시설은_30일이_지나면_오래된_정보다() {
		for (Kind kind : new Kind[] { Kind.MUSEUM, Kind.CULTURAL_SITE }) {
			assertThat(Freshness.stale(kind, NOW.minusHours(49), NOW)).isFalse();
			assertThat(Freshness.stale(kind, NOW.minusDays(30), NOW)).isFalse();
			assertThat(Freshness.stale(kind, NOW.minusDays(30).minusSeconds(1), NOW)).isTrue();
		}
	}

	@Test
	void 한_번도_성공하지_못했으면_오래된_것으로_본다() {
		assertThat(Freshness.stale(Kind.FESTIVAL, null, NOW)).isTrue();
		// 종류가 정해지지 않은 것은 더 엄한 쪽(행사)으로 본다.
		assertThat(Freshness.stale(null, NOW.minusHours(49), NOW)).isTrue();
	}

	@Test
	void 상세는_행사_7일_시설_30일이_되면_다시_받는다() {
		assertThat(Freshness.detailDue(Kind.FESTIVAL, NOW.minusDays(7).plusSeconds(1), NOW)).isFalse();
		assertThat(Freshness.detailDue(Kind.FESTIVAL, NOW.minusDays(7), NOW)).isTrue();
		assertThat(Freshness.detailDue(Kind.MUSEUM, NOW.minusDays(29), NOW)).isFalse();
		assertThat(Freshness.detailDue(Kind.MUSEUM, NOW.minusDays(30), NOW)).isTrue();
		assertThat(Freshness.detailDue(Kind.MUSEUM, null, NOW)).isTrue();
		assertThat(Freshness.detailAge(Kind.EXHIBITION)).isEqualTo(Duration.ofDays(7));
		assertThat(Freshness.detailAge(Kind.CULTURAL_SITE)).isEqualTo(Duration.ofDays(30));
	}

}
