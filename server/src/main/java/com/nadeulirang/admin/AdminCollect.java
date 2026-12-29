package com.nadeulirang.admin;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import com.nadeulirang.collect.CollectLock;
import com.nadeulirang.collect.CollectStore;
import com.nadeulirang.collect.CultureCollector;
import com.nadeulirang.collect.KcisaCollector;
import com.nadeulirang.collect.StandardCollector;
import com.nadeulirang.collect.StandardCollector.Dataset;
import com.nadeulirang.collect.StopSignal;
import com.nadeulirang.collect.TourApiCollector;

/**
 * 관리자의 '수집 시작'. 원천을 차례로 받고, 화면이 물을 때마다 어디까지 했는지 알려 준다.
 *
 * 흐름: 시작 → 자물쇠를 쥔다(다른 수집이 돌면 거절) → 뒤에서 스레드 하나가 원천마다 수집기를 돌리고 카드 값을 다시 만든다 → 자물쇠를 푼다.
 * 선택: 따로 프로그램을 켜지 않고 웹 서버 안에서 돈다. 1GB 서버에서 Java를 하나 더 켜지 않으려는 것이고, 멈추기와 진행을 바로 알 수 있다.
 *       상세는 남은 호출에 맞춰 줄이고, 목록을 끝까지 받을 호출이 모자란 원천은 시작하지 않는다.
 *       진행은 메모리에만 둔다. 서버를 다시 켜면 돌던 수집은 끊기고, 받은 데까지는 남는다(호출 기록은 수집 이력에 있다).
 */
@Service
class AdminCollect {

	/** 시작하면 할 일의 짐작. left는 24시간 상한까지 남은 호출이다. */
	record Plan(String source, int listCalls, int detailItems, int detailCalls, int left) {
		boolean enough() {
			return left > 0 && left >= listCalls;
		}
	}

	/** outcome은 WAITING·RUNNING·DONE·STOPPED(관리자가 멈춤)·LIMIT(상한)·ERROR. expected는 짐작한 호출 수다. */
	record Step(String source, int expected, int calls, int failed, String outcome) {
	}

	/** 한 번도 시작하지 않았으면 startedAt이 null이고 steps가 비어 있다. 끝난 뒤에는 마지막 결과가 남는다. */
	record Now(boolean running, boolean stopping, OffsetDateTime startedAt, OffsetDateTime endedAt, List<Step> steps, List<Plan> plans) {
	}

	enum Started {
		OK, BUSY, NOT_ENOUGH
	}

	/** 한 번에 받는 상세의 최대. 예약 수집(deploy/collect.sh)과 같다. */
	private static final Map<String, Integer> DETAIL_ITEMS = Map.of("TOURAPI", 105, "CULTURE_INFO", 200);
	private static final Logger log = LoggerFactory.getLogger(AdminCollect.class);

	private final JdbcClient jdbc;
	private final CollectStore store;
	private final CollectLock lock;
	private final StopSignal stop;
	private final TourApiCollector tourApi;
	private final StandardCollector standard;
	private final CultureCollector culture;
	private final KcisaCollector kcisa;

	// 아래 값은 모두 this를 잠그고 읽고 쓴다.
	private boolean running;
	private OffsetDateTime startedAt;
	private OffsetDateTime endedAt;
	private OffsetDateTime stepAt;
	private List<Step> steps = List.of();

	AdminCollect(JdbcClient jdbc, CollectStore store, CollectLock lock, StopSignal stop, TourApiCollector tourApi, StandardCollector standard,
			CultureCollector culture, KcisaCollector kcisa) {
		this.jdbc = jdbc;
		this.store = store;
		this.lock = lock;
		this.stop = stop;
		this.tourApi = tourApi;
		this.standard = standard;
		this.culture = culture;
		this.kcisa = kcisa;
	}

	synchronized boolean running() {
		return running;
	}

	synchronized Now now() {
		List<Step> shown = steps.stream().map(step -> step.outcome().equals("RUNNING") ? counted(step, "RUNNING") : step).toList();
		return new Now(running, running && stop.requested(), startedAt, endedAt, shown, running ? List.of() : plans());
	}

	/** @param sources 받을 원천. 호출이 모자란 원천은 빼고, 남는 것이 없으면 시작하지 않는다 */
	synchronized Started start(List<String> sources, boolean details) {
		if (running) {
			return Started.BUSY;
		}
		List<Plan> chosen = plans().stream().filter(plan -> sources.contains(plan.source()) && plan.enough()).toList();
		if (chosen.isEmpty()) {
			return Started.NOT_ENOUGH;
		}
		Optional<CollectLock.Held> held = lock.tryAcquire();
		if (held.isEmpty()) {
			return Started.BUSY;
		}
		stop.clear();
		running = true;
		startedAt = OffsetDateTime.now();
		endedAt = null;
		steps = new ArrayList<>(chosen.stream()
				.map(plan -> new Step(plan.source(), plan.listCalls() + (details ? plan.detailCalls() : 0), 0, 0, "WAITING")).toList());
		Thread thread = new Thread(() -> runAll(chosen, details, held.get()), "admin-collect");
		// 서버를 끌 때 수집이 끝나기를 기다리지 않는다.
		thread.setDaemon(true);
		thread.start();
		return Started.OK;
	}

	synchronized void stop() {
		if (running) {
			stop.request();
		}
	}

	private void runAll(List<Plan> plans, boolean details, CollectLock.Held held) {
		try (held) {
			for (int i = 0; i < plans.size(); i++) {
				if (stop.requested()) {
					finish(i, "STOPPED");
					continue;
				}
				Plan plan = plans.get(i);
				begin(i);
				String outcome;
				try {
					outcome = outcome(collect(plan.source(), details ? plan.detailItems() : 0));
					store.refreshPlaces();
				}
				catch (RuntimeException e) {
					// 메시지에 주소가 섞였을 수 있어 종류만 남긴다.
					log.error("관리자 수집 실패: {} {}", plan.source(), e.getClass().getSimpleName());
					outcome = "ERROR";
				}
				finish(i, outcome);
				log.info("관리자 수집 끝: {} {}", plan.source(), outcome);
			}
		}
		finally {
			synchronized (this) {
				running = false;
				// DB가 끊겨 결과를 적지 못한 원천이 도는 것처럼 남지 않게 한다.
				steps.replaceAll(step -> List.of("RUNNING", "WAITING").contains(step.outcome())
						? new Step(step.source(), step.expected(), step.calls(), step.failed(), "ERROR") : step);
				endedAt = OffsetDateTime.now();
			}
		}
	}

	/** @return 중간에 끝낸 까닭(끝까지 했으면 null) */
	private String collect(String source, int detailItems) {
		int limit = AdminQueries.LIMITS.get(source);
		return switch (source) {
			case "TOURAPI" -> tourApi.run(Integer.MAX_VALUE, detailItems, limit, false).stoppedBy();
			case "KCISA_EXHIBITION" -> kcisa.run(Integer.MAX_VALUE, limit).stoppedBy();
			case "CULTURE_INFO" -> culture.run(Integer.MAX_VALUE, detailItems, limit, false).stoppedBy();
			case "FESTIVAL_STD" -> standard.run(Dataset.FESTIVAL, Integer.MAX_VALUE, limit, false).stoppedBy();
			case "MUSEUM_STD" -> standard.run(Dataset.MUSEUM, Integer.MAX_VALUE, limit, false).stoppedBy();
			default -> throw new IllegalArgumentException(source);
		};
	}

	static String outcome(String stoppedBy) {
		if (stoppedBy == null) {
			return "DONE";
		}
		return stoppedBy.equals(StopSignal.REASON) ? "STOPPED" : stoppedBy.startsWith("24시간 호출 상한") ? "LIMIT" : "ERROR";
	}

	private synchronized void begin(int index) {
		stepAt = OffsetDateTime.now();
		Step step = steps.get(index);
		steps.set(index, new Step(step.source(), step.expected(), 0, 0, "RUNNING"));
	}

	private synchronized void finish(int index, String outcome) {
		Step step = steps.get(index);
		steps.set(index, step.outcome().equals("WAITING") ? new Step(step.source(), step.expected(), 0, 0, outcome) : counted(step, outcome));
	}

	/** 지금 원천을 시작한 뒤의 호출 기록을 센다. */
	private Step counted(Step step, String outcome) {
		return jdbc.sql("select count(*) as calls, count(*) filter (where outcome = 'ERROR') as failed from source_call where source = :source and requested_at >= :since")
				.param("source", step.source()).param("since", stepAt)
				.query((rs, rowNum) -> new Step(step.source(), step.expected(), rs.getInt("calls"), rs.getInt("failed"), outcome)).single();
	}

	private List<Plan> plans() {
		OffsetDateTime since = OffsetDateTime.now().minusHours(24);
		// 한눈에보는문화정보는 제공이 끝나 받을 수 없다(2026-12-29). 시작할 원천으로 내놓지 않는다.
		return AdminQueries.LIMITS.entrySet().stream().filter(limit -> !limit.getKey().equals("CULTURE_INFO")).map(limit -> {
			String source = limit.getKey();
			int left = Math.max(0, limit.getValue() - store.callsSince(source, since));
			int list = listCalls(source);
			int each = AdminQueries.DETAIL_CALLS.getOrDefault(source, 0);
			int most = each == 0 ? 0 : Math.min(DETAIL_ITEMS.get(source), Math.max(0, left - list) / each);
			int items = most == 0 ? 0 : store.itemsNeedingDetail(source, most).size();
			return new Plan(source, list, items, items * each, left);
		}).toList();
	}

	/**
	 * 목록을 끝까지 받는 데 드는 호출 수의 짐작. 범위마다 원천이 마지막으로 알려 준 전체 건수를 한 쪽 20건으로 나눈다.
	 * 쪽 번호와 날짜는 부를 때마다 달라 범위를 가를 때 뺀다. 한 번만 부른 범위는 시험 삼아 부른 것이라 세지 않는다. 받은 적이 없으면 0이다.
	 */
	private int listCalls(String source) {
		// 전시정보(통합)는 전체가 아니라 앞의 정해 둔 쪽만 받는다.
		if (source.equals("KCISA_EXHIBITION")) {
			return KcisaCollector.PAGES;
		}
		return jdbc.sql("""
				select coalesce(sum(greatest(1, ceil(total / 20.0))), 0)::int from (
				    select (array_agg(total_count order by requested_at desc))[1] as total from source_call
				    where source = :source and operation !~ '^(detail|areaBasedSync)' and total_count > 0
				    group by operation, regexp_replace(params, '(pageNo|eventStartDate|eventEndDate|from|to)=[^&]*&?', '', 'gi')
				    having count(*) > 1) t""").param("source", source).query(Integer.class).single();
	}

}
