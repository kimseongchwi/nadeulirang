package com.nadeulirang.admin;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.nadeulirang.collect.Hiding;
import com.nadeulirang.collect.Kind;
import com.nadeulirang.collect.Periods;
import com.nadeulirang.collect.Regions;

/**
 * 관리자 화면의 조회(대시보드·공고·수집). 저장해 둔 값만 읽고 원천은 부르지 않는다.
 *
 * 앱의 조회({@code PlaceQueries})와 다른 점: 숨긴 것·끝난 것·종류를 정하지 못한 것까지 모두 보인다.
 * 수집 한 번(Run)은 따로 기록해 두지 않아, 호출 기록에서 5분 넘게 쉰 곳을 경계로 나눠 센다. 그래서 자동인지 수동인지는 알 수 없다.
 */
@Repository
class AdminQueries {

	static final int PAGE_SIZE = 30;

	/** 원천의 순서와 24시간 호출 상한(CLAUDE.md의 수집 명령과 같은 값). */
	static final Map<String, Integer> LIMITS = new LinkedHashMap<>();
	static {
		LIMITS.put("TOURAPI", 800);
		LIMITS.put("FESTIVAL_STD", 8000);
		LIMITS.put("KCISA_EXHIBITION", 300);
		LIMITS.put("CULTURE_INFO", 800);
		LIMITS.put("MUSEUM_STD", 8000);
	}

	/** 상세가 있는 원천과 한 대상의 상세를 받는 데 드는 호출 수. 표준데이터 두 원천은 목록뿐이라 하나만 다시 받을 수 없다. */
	static final Map<String, Integer> DETAIL_CALLS = new java.util.TreeMap<>(Map.of("TOURAPI", 4, "CULTURE_INFO", 1));

	private static final String ENDED = "coalesce(kind not in ('MUSEUM', 'CULTURAL_SITE') and end_date < :today, false)";
	private static final String WAITING = "(" + ENDED + " and not hidden and not " + Hiding.SQL + " and visibility is null)";
	private static final String CONFLICT = "(address_conflict or fee_conflict or schedule_conflict)";

	/** 삭제할 수 있는 공고: 끝났고 지금 숨겨진 것. 수집기가 이미 끝난 행사는 새로 담지 않아 지워도 되살아나지 않는다. */
	static final String DELETABLE = "(" + ENDED + " and (hidden or " + Hiding.SQL + "))";

	/** 대관 모집 공고. 일부러 앱에 내지 않는 것이라 사람이 확인할 것으로 세지 않는다(CultureMapper의 RENTAL_NOTICE와 같은 조건). */
	private static final String RENTAL = "coalesce(kind is null and title ~ '대관\\s*모집', false)";

	/** 공고의 상태. 겹치면 앞의 것이다: 숨김 → 분류 대기 → 종료 → 노출. 앱에는 노출만 나온다. */
	private static final String HIDDEN = "(hidden or " + Hiding.SQL + " or " + RENTAL + ")";
	private static final String STATUS = "case when " + HIDDEN + " then 'HIDDEN' when kind is null then 'UNCLASSIFIED' when " + ENDED
			+ " then 'ENDED' else 'VISIBLE' end";

	record Counts(int total, int visible, int ended, int hidden, int conflict, int unclassified, int endedAll, int endedHidden, int endedWaiting) {
	}

	record KindCount(Kind kind, int total, int visible, int ended) {
	}

	/** 원천 하나의 지금. lastFailed는 마지막 수집에서 실패한 호출 수다. */
	record SourceState(String source, int items, Integer details, int calls24h, int limit, OffsetDateTime lastAt, int lastFailed) {
	}

	record RunSource(String source, int calls, int failed, OffsetDateTime startedAt, OffsetDateTime endedAt) {
	}

	record Run(long id, OffsetDateTime startedAt, OffsetDateTime endedAt, int calls, int failed, List<RunSource> sources) {
	}

	/** 상세를 받다 실패한 뒤 아직 다시 받지 못한 대상. */
	record Failure(long placeId, String title, String source, String reason, OffsetDateTime at) {
	}

	record Dashboard(Counts counts, int details, int detailTargets, int failures, List<KindCount> kinds, List<SourceState> sources, List<Run> runs) {
	}

	record Collect(List<SourceState> sources, List<Failure> failures, List<Run> runs) {
	}

	record Search(String view, String q, String kind, String region, String source, String sort, int page) {
	}

	record Place(long id, String title, Kind kind, String regionName, String addr1, LocalDate startDate, LocalDate endDate, String feeStatus,
			BigDecimal feeAmount, boolean addressConflict, boolean feeConflict, boolean scheduleConflict, String status, List<String> sources, boolean ended,
			Hiding.Reason hiddenBy, LocalDate hiddenOn, LocalDate hidesOn) {
	}

	/** 이 공고를 다시 받을 수 있는 원천과 그때 쓰는 호출 수, 오늘 남은 호출 수. */
	record Recollect(String source, int calls, int left) {
	}

	record Places(Counts counts, int total, int page, int pageSize, List<Place> items) {
	}

	record SourceValue(String source, String title, String addr1, String addr2, LocalDate startDate, LocalDate endDate, String feeText,
			String tel, LocalDateTime sourceModified, OffsetDateTime listFetchedAt, OffsetDateTime detailFetchedAt) {
	}

	record PlaceDetail(Place place, List<SourceValue> values, List<Recollect> recollect) {
	}

	/** 수집 한 번에 바뀐 대상. change는 NEW(처음 받음)·CHANGED(내용이 바뀜)·DETAIL(상세를 처음 받음)이다. */
	record Change(Long placeId, String title, String source, String change) {
	}

	record ChangeCount(String source, String change, int count) {
	}

	record RunDetail(Run run, List<ChangeCount> counts, int total, int page, int pageSize, List<Change> items) {
	}

	private final JdbcClient jdbc;

	AdminQueries(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	Dashboard dashboard() {
		List<KindCount> kinds = jdbc.sql("select kind, count(*) as total, count(*) filter (where status = 'VISIBLE') as visible, "
				+ "count(*) filter (where status = 'ENDED') as ended from (select kind, " + STATUS
				+ " as status from place) p group by kind order by (kind is null), total desc").param("today", today())
				.query(KindCount.class).list();
		List<Run> runs = runs();
		List<SourceState> sources = sources(runs);
		List<SourceState> detailed = sources.stream().filter(source -> source.details() != null).toList();
		return new Dashboard(counts(), detailed.stream().mapToInt(SourceState::details).sum(), detailed.stream().mapToInt(SourceState::items).sum(),
				failures().size(), kinds, sources, runs.stream().limit(5).toList());
	}

	Collect collect() {
		List<Run> runs = runs();
		return new Collect(sources(runs), failures(), runs);
	}

	Places places(Search search) {
		Map<String, Object> params = new HashMap<>();
		params.put("today", today());
		StringBuilder where = new StringBuilder("where true");
		switch (search.view()) {
			case "visible", "ended", "hidden", "unclassified" -> {
				where.append(" and ").append(STATUS).append(" = :status");
				params.put("status", search.view().toUpperCase());
			}
			// 종료 공고의 세 갈래: 끝난 것 모두, 그 가운데 숨긴 것, 6개월이 되면 숨을 것
			case "ended-all" -> where.append(" and ").append(ENDED);
			case "ended-hidden" -> where.append(" and ").append(DELETABLE);
			case "ended-waiting" -> where.append(" and ").append(WAITING);
			case "conflict" -> where.append(" and ").append(CONFLICT);
			default -> {
			}
		}
		if (search.kind() != null) {
			where.append(" and kind = :kind");
			params.put("kind", search.kind());
		}
		if (search.region() != null) {
			where.append(" and region = :region");
			params.put("region", search.region());
		}
		if (search.source() != null) {
			where.append(" and exists (select 1 from source_item s where s.place_id = place.id and s.source = :source)");
			params.put("source", search.source());
		}
		if (search.q() != null) {
			where.append(" and (replace(coalesce(title, '') || ' ' || coalesce(addr1, ''), ' ', '') ilike :q escape '\\' or id::text = :exact)");
			params.put("q", "%" + search.q().replace(" ", "").replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
			params.put("exact", search.q());
		}
		String order = switch (search.sort()) {
			case "name" -> "title nulls last, id";
			case "ending" -> "end_date nulls last, id";
			case "ended" -> "end_date desc nulls last, id";
			default -> "last_fetched_at desc nulls last, id desc";
		};
		int total = jdbc.sql("select count(*) from place " + where).params(params).query(Integer.class).single();
		params.put("limit", PAGE_SIZE);
		params.put("offset", (search.page() - 1) * PAGE_SIZE);
		List<Place> items = jdbc.sql(placeColumns() + " from place " + where + " order by " + order + " limit :limit offset :offset")
				.params(params).query(AdminQueries::place).list();
		return new Places(counts(), total, search.page(), PAGE_SIZE, items);
	}

	Optional<PlaceDetail> place(long id) {
		Optional<Place> place = jdbc.sql(placeColumns() + " from place where id = :id").param("id", id).param("today", today())
				.query(AdminQueries::place).optional();
		return place.map(found -> new PlaceDetail(found, jdbc.sql("""
				select source, title, addr1, addr2, start_date, end_date, fee_text, tel, source_modified, list_fetched_at, detail_fetched_at
				from source_item where place_id = :id order by (source <> 'TOURAPI'), id""").param("id", id).query(SourceValue.class).list(), recollects(found.sources())));
	}

	private List<Recollect> recollects(List<String> sources) {
		return DETAIL_CALLS.keySet().stream().filter(sources::contains).map(source -> new Recollect(source, DETAIL_CALLS.get(source),
				Math.max(0, LIMITS.get(source) - jdbc.sql("select count(*) from source_call where source = :source and requested_at > now() - interval '24 hours'")
						.param("source", source).query(Integer.class).single()))).toList();
	}

	Optional<RunDetail> run(long id, String change, int page) {
		Optional<Run> run = runs().stream().filter(found -> found.id() == id).findFirst();
		if (run.isEmpty()) {
			return Optional.empty();
		}
		// 원문이 새로 쌓인 대상을 세 가지로 나눈다. 내용이 그대로면 원문이 쌓이지 않아 여기에 나오지 않는다.
		// 한 대상이 여러 번 걸리면 NEW → CHANGED → DETAIL 순으로 하나만 센다.
		String changes = """
				with fresh as (
				    select r.source, r.source_id,
				        case when not exists (select 1 from source_record o where o.source = r.source and o.source_id = r.source_id
				                 and o.first_fetched_at < :from) then 1
				             when exists (select 1 from source_record o where o.source = r.source and o.source_id = r.source_id
				                 and o.operation = r.operation and o.first_fetched_at < :from) then 2
				             else 3 end as rank
				    from source_record r where r.first_fetched_at >= :from and r.first_fetched_at < :to
				), changes as (
				    select i.place_id, i.title, i.source, i.id, case min(f.rank) when 1 then 'NEW' when 2 then 'CHANGED' else 'DETAIL' end as change
				    from fresh f join source_item i on i.source = f.source and i.source_id = f.source_id
				    group by i.id, i.place_id, i.title, i.source
				)
				""";
		Map<String, Object> params = new HashMap<>();
		params.put("from", run.get().startedAt());
		params.put("to", run.get().endedAt().plusMinutes(5));
		List<ChangeCount> counts = jdbc.sql(changes + "select source, change, count(*) as count from changes group by source, change")
				.params(params).query(ChangeCount.class).list();
		int total = counts.stream().filter(count -> change == null || count.change().equals(change)).mapToInt(ChangeCount::count).sum();
		String where = "";
		if (change != null) {
			where = " where change = :change";
			params.put("change", change);
		}
		params.put("limit", PAGE_SIZE);
		params.put("offset", (page - 1) * PAGE_SIZE);
		List<Change> items = jdbc.sql(changes + "select place_id, title, source, change from changes" + where
				+ " order by array_position(array['NEW', 'CHANGED', 'DETAIL'], change), id limit :limit offset :offset").params(params)
				.query(Change.class).list();
		return Optional.of(new RunDetail(run.get(), counts, total, page, PAGE_SIZE, items));
	}

	private Counts counts() {
		return jdbc.sql("select count(*) as total, count(*) filter (where status = 'VISIBLE') as visible, count(*) filter (where status = 'ENDED') as ended, "
				+ "count(*) filter (where status = 'HIDDEN') as hidden, count(*) filter (where conflict) as conflict, "
				+ "count(*) filter (where status = 'UNCLASSIFIED') as unclassified, count(*) filter (where ended) as ended_all, "
				+ "count(*) filter (where deletable) as ended_hidden, count(*) filter (where waiting) as ended_waiting from (select " + STATUS + " as status, "
				+ CONFLICT + " as conflict, " + ENDED + " as ended, " + DELETABLE + " as deletable, " + WAITING + " as waiting from place) p").param("today", today()).query(Counts.class).single();
	}

	/** 최근 90일의 수집. 새것이 먼저다. id는 그 수집의 첫 호출 번호다. */
	private List<Run> runs() {
		record Row(long grp, long id, RunSource source) {
		}
		List<Row> rows = jdbc.sql("""
				select grp, source, min(id) as id, count(*) as calls, count(*) filter (where outcome = 'ERROR') as failed,
				    min(requested_at) as started_at, max(requested_at) as ended_at
				from (select *, sum(brk) over (order by requested_at, id) as grp
				      from (select *, case when requested_at - lag(requested_at) over (order by requested_at, id) <= interval '5 minutes' then 0 else 1 end as brk
				            from source_call where requested_at > now() - interval '90 days') a) b
				group by grp, source order by grp desc, started_at""").query((rs, rowNum) -> new Row(rs.getLong("grp"), rs.getLong("id"),
						new RunSource(rs.getString("source"), rs.getInt("calls"), rs.getInt("failed"), rs.getObject("started_at", OffsetDateTime.class),
								rs.getObject("ended_at", OffsetDateTime.class)))).list();
		Map<Long, List<Row>> groups = new LinkedHashMap<>();
		rows.forEach(row -> groups.computeIfAbsent(row.grp(), key -> new ArrayList<>()).add(row));
		return groups.values().stream().map(group -> {
			List<RunSource> sources = group.stream().map(Row::source).toList();
			return new Run(group.stream().mapToLong(Row::id).min().orElseThrow(), sources.getFirst().startedAt(),
					sources.stream().map(RunSource::endedAt).max(OffsetDateTime::compareTo).orElseThrow(),
					sources.stream().mapToInt(RunSource::calls).sum(), sources.stream().mapToInt(RunSource::failed).sum(), sources);
		}).toList();
	}

	private List<SourceState> sources(List<Run> runs) {
		record Items(String source, int items, int details) {
		}
		Map<String, Items> items = new HashMap<>();
		jdbc.sql("select source, count(*) as items, count(detail_fetched_at) as details from source_item group by source").query(Items.class).list()
				.forEach(row -> items.put(row.source(), row));
		Map<String, Integer> calls = new HashMap<>();
		jdbc.sql("select source, count(*) as calls from source_call where requested_at > now() - interval '24 hours' group by source")
				.query((rs, rowNum) -> calls.put(rs.getString("source"), rs.getInt("calls"))).list();
		return LIMITS.entrySet().stream().map(limit -> {
			String source = limit.getKey();
			Items count = items.getOrDefault(source, new Items(source, 0, 0));
			Optional<RunSource> last = runs.stream().flatMap(run -> run.sources().stream()).filter(row -> row.source().equals(source)).findFirst();
			// 표준데이터와 전시정보는 목록이 전부라 상세가 없다.
			return new SourceState(source, count.items(), DETAIL_CALLS.containsKey(source) ? count.details() : null, calls.getOrDefault(source, 0),
					limit.getValue(), last.map(RunSource::endedAt).orElse(null), last.map(RunSource::failed).orElse(0));
		}).toList();
	}

	private List<Failure> failures() {
		return jdbc.sql("""
				select place_id, title, source, last_failure_reason as reason, last_failure_at as at from source_item
				where last_failure_at is not null and (detail_fetched_at is null or detail_fetched_at < last_failure_at)
				order by last_failure_at desc limit 100""").query(Failure.class).list();
	}

	private static String placeColumns() {
		return "select *, " + STATUS + " as status, " + ENDED + " as ended, (select string_agg(distinct s.source, ',') from source_item s where s.place_id = place.id) as sources";
	}

	private static Place place(ResultSet rs, int rowNum) throws SQLException {
		String kind = rs.getString("kind");
		String sources = rs.getString("sources");
		Kind parsed = kind == null ? null : Kind.valueOf(kind);
		LocalDate end = rs.getObject("end_date", LocalDate.class);
		LocalDate hidesOn = Hiding.hidesOn(parsed, end);
		Hiding.Reason hiddenBy = Hiding.of(rs.getBoolean("hidden"), rs.getString("visibility"), parsed, end, today());
		if (hiddenBy == null && "HIDDEN".equals(rs.getString("status"))) {
			hiddenBy = Hiding.Reason.RENTAL;
		}
		// 원천이 언제 비표출로 돌렸는지는 받지 못해 날짜가 없다.
		LocalDate hiddenOn = hiddenBy == Hiding.Reason.EXPIRED ? hidesOn
				: hiddenBy == Hiding.Reason.ADMIN ? Periods.today(rs.getObject("visibility_at", OffsetDateTime.class).toInstant()) : null;
		return new Place(rs.getLong("id"), rs.getString("title"), parsed, Regions.name(rs.getString("region")),
				rs.getString("addr1"), rs.getObject("start_date", LocalDate.class), end,
				rs.getString("fee_status"), rs.getBigDecimal("fee_amount"), rs.getBoolean("address_conflict"), rs.getBoolean("fee_conflict"),
				rs.getBoolean("schedule_conflict"), rs.getString("status"), sources == null ? List.of() : List.of(sources.split(",")),
				rs.getBoolean("ended"), hiddenBy, hiddenOn, "SHOW".equals(rs.getString("visibility")) ? null : hidesOn);
	}

	private static LocalDate today() {
		return Periods.today(java.time.Instant.now());
	}

}
