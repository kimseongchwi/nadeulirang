package com.nadeulirang.admin;

import java.time.LocalDate;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.nadeulirang.collect.CollectStore;
import com.nadeulirang.collect.CultureCollector;
import com.nadeulirang.collect.Hiding;
import com.nadeulirang.collect.Periods;
import com.nadeulirang.collect.TourApiCollector;

/**
 * 관리자가 공고에 하는 일: 숨기기, 다시 보이기, 삭제, 재수집.
 *
 * 선택: 삭제는 '끝났고 숨겨진 공고'만 된다. 우리 대상과 원천별 값은 지우고 받은 원문(source_record)은 남긴다.
 *       조건은 화면이 아니라 여기서 다시 본다(화면을 연 뒤에 값이 바뀌었을 수 있다).
 *       재수집은 공고 하나의 상세만이다. 원천 전체를 다시 받는 것은 {@link AdminCollect}가 한다.
 */
@Service
class AdminPlaceActions {

	private static final Logger log = LoggerFactory.getLogger(AdminPlaceActions.class);

	private final JdbcClient jdbc;
	private final CollectStore store;
	private final TourApiCollector tourApi;
	private final CultureCollector culture;

	AdminPlaceActions(JdbcClient jdbc, CollectStore store, TourApiCollector tourApi, CultureCollector culture) {
		this.jdbc = jdbc;
		this.store = store;
		this.tourApi = tourApi;
		this.culture = culture;
	}

	int hide(List<Long> ids) {
		return jdbc.sql("update place set visibility = 'HIDE', visibility_at = now() where id in (:ids) and visibility is distinct from 'HIDE'")
				.param("ids", ids).update();
	}

	/** 다시 보인다. 6개월이 지난 것은 SHOW로 두어 다시 숨지 않게 하고, 아니면 규칙대로 되돌린다. 원천이 비표출로 돌린 것은 풀지 않는다. */
	int show(List<Long> ids) {
		return jdbc.sql("update place set visibility_at = now(), visibility = case when " + Hiding.EXPIRED_SQL
				+ " then 'SHOW' end where id in (:ids) and not hidden").param("ids", ids).param("today", today()).update();
	}

	@Transactional
	int delete(List<Long> ids) {
		List<Long> targets = jdbc.sql("select id from place where id in (:ids) and " + AdminQueries.DELETABLE + " for update").param("ids", ids)
				.param("today", today()).query(Long.class).list();
		if (targets.isEmpty()) {
			return 0;
		}
		jdbc.sql("delete from source_item where place_id in (:ids)").param("ids", targets).update();
		log.info("관리자가 종료 공고를 지웠다: {}", targets);
		return jdbc.sql("delete from place where id in (:ids)").param("ids", targets).update();
	}

	/** @return 다시 받을 수 있는 원천을 모두 받았는가 */
	boolean recollect(long id) {
		record Item(String source, String sourceId) {
		}
		List<Item> items = jdbc.sql("select source, source_id from source_item where place_id = :id and source in ('TOURAPI', 'CULTURE_INFO')")
				.param("id", id).query(Item.class).list();
		boolean done = !items.isEmpty();
		for (Item item : items) {
			int limit = AdminQueries.LIMITS.get(item.source());
			String failed = item.source().equals("TOURAPI") ? tourApi.recollect(item.sourceId(), limit) : culture.recollect(item.sourceId(), limit);
			if (failed != null) {
				log.warn("재수집 실패: place {} {} {}", id, item.source(), failed);
				done = false;
			}
		}
		// 일부만 받았어도 받은 값은 카드에 반영한다.
		store.refreshPlace(id);
		return done;
	}

	private static LocalDate today() {
		return Periods.today(java.time.Instant.now());
	}

}
