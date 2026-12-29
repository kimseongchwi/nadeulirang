package com.nadeulirang.admin;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.OffsetDateTime;

import org.junit.jupiter.api.Test;

/** 북마크 맞추기의 규칙. DB 없이 돈다. */
class BookmarksTest {

	@Test
	void 다른_계정의_것이던_북마크는_합치지_않는다() {
		assertThat(Bookmarks.accepts(null, 1)).as("로그인하지 않고 담은 것").isTrue();
		assertThat(Bookmarks.accepts(1L, 1)).isTrue();
		assertThat(Bookmarks.accepts(1000L, 1000)).as("큰 번호도 값으로 견준다").isTrue();
		assertThat(Bookmarks.accepts(2L, 1)).isFalse();
	}

	@Test
	void 기기의_시계가_앞서_있으면_지금으로_적는다() {
		OffsetDateTime now = OffsetDateTime.parse("2026-12-29T21:00:00+09:00");
		assertThat(Bookmarks.savedAt(now.plusDays(1), now)).isEqualTo(now);
		assertThat(Bookmarks.savedAt(now.minusDays(1), now)).isEqualTo(now.minusDays(1));
	}

}
