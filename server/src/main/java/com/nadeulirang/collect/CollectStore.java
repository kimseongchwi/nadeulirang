package com.nadeulirang.collect;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.nadeulirang.collect.Fees.FeeStatus;

/**
 * 수집 단계가 쓰는 DB 접근을 한곳에 모았다. SQL을 직접 쓰는 JdbcClient를 쓴다(ORM 없음).
 * 테이블 뜻은 db/migration/V1__collect_tables.sql의 주석에 있다.
 */
@Repository
public class CollectStore {

	private final JdbcClient jdbc;

	public CollectStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	// ---- 호출 기록과 예산 ----

	public void recordCall(String source, String operation, String params, OffsetDateTime at, String outcome, String resultCode,
			Integer totalCount, Integer rowCount) {
		jdbc.sql("""
				insert into source_call (source, operation, params, requested_at, outcome, result_code, total_count, row_count)
				values (:source, :operation, :params, :at, :outcome, :resultCode, :totalCount, :rowCount)""")
				.param("source", source).param("operation", operation).param("params", params).param("at", at)
				.param("outcome", outcome).param("resultCode", resultCode).param("totalCount", totalCount)
				.param("rowCount", rowCount).update();
	}

	/** 그 시각 뒤로 부른 횟수. 성공·오류·시간 초과를 모두 센다. */
	public int callsSince(String source, OffsetDateTime since) {
		return jdbc.sql("select count(*) from source_call where source = :source and requested_at > :since")
				.param("source", source).param("since", since).query(Integer.class).single();
	}

	/** 가장 최근 호출의 오류 코드(성공이었으면 빈 값). 하루 한도 초과(22)는 24시간이 지나면 지난 일로 보고 건너뛴다. */
	public Optional<String> lastResultCode(String source) {
		return jdbc.sql("""
				select coalesce(result_code, '') from source_call
				where source = :source and (result_code is distinct from '22' or requested_at > now() - interval '24 hours')
				order by id desc limit 1""")
				.param("source", source).query(String.class).optional().filter(code -> !code.isEmpty());
	}

	// ---- 원문 ----

	/** 원문을 남긴다. 같은 내용을 다시 받으면 행을 더하지 않고 마지막으로 받은 시각만 고친다. */
	public void saveRecord(String source, String operation, String sourceId, String payload, LocalDateTime sourceModified, OffsetDateTime now) {
		jdbc.sql("""
				insert into source_record (source, operation, source_id, payload, payload_hash, source_modified, first_fetched_at, last_fetched_at)
				values (:source, :operation, :sourceId, cast(:payload as jsonb), :hash, :modified, :now, :now)
				on conflict (source, operation, source_id, payload_hash) do update set last_fetched_at = excluded.last_fetched_at""")
				.param("source", source).param("operation", operation).param("sourceId", sourceId).param("payload", payload)
				.param("hash", Identity.sha256(payload)).param("modified", sourceModified).param("now", now).update();
	}

	/** 그 대상의 원문 가운데 가장 최근에 받은 것. */
	public Optional<String> latestPayload(String source, String sourceId, List<String> operations) {
		return jdbc.sql("""
				select payload::text from source_record
				where source = :source and source_id = :sourceId and operation in (:operations)
				order by last_fetched_at desc, id desc limit 1""")
				.param("source", source).param("sourceId", sourceId).param("operations", operations).query(String.class)
				.optional();
	}

	/** 그 대상의 원문 전부(받은 순서). 한 대상이 여러 행으로 오는 표준데이터에서 쓴다. */
	public List<String> payloads(String source, String sourceId, String operation) {
		return jdbc.sql("""
				select payload::text from source_record
				where source = :source and source_id = :sourceId and operation = :operation
				order by last_fetched_at, id""")
				.param("source", source).param("sourceId", sourceId).param("operation", operation).query(String.class).list();
	}

	// ---- 가공한 값 ----

	public Optional<SourceItem> findItem(String source, String sourceId) {
		return jdbc.sql("select * from source_item where source = :source and source_id = :sourceId").param("source", source)
				.param("sourceId", sourceId).query(CollectStore::mapItem).optional();
	}

	/** 처음 보는 대상이면 place를 하나 만들어 잇고, 아는 대상이면 값만 고친다. */
	@Transactional
	public void saveItem(String source, SourceItem item, OffsetDateTime listFetchedAt) {
		Map<String, Object> params = new HashMap<>();
		params.put("source", source);
		params.put("sourceId", item.sourceId());
		params.put("contentTypeId", item.contentTypeId());
		params.put("lcls1", item.lcls1());
		params.put("lcls2", item.lcls2());
		params.put("lcls3", item.lcls3());
		params.put("kind", item.kind() == null ? null : item.kind().name());
		params.put("title", item.title());
		params.put("addr1", item.addr1());
		params.put("addr2", item.addr2());
		params.put("sidoCode", item.sidoCode());
		params.put("sigunguCode", item.sigunguCode());
		params.put("longitude", item.longitude());
		params.put("latitude", item.latitude());
		params.put("tel", item.tel());
		params.put("imageUrl", item.imageUrl());
		params.put("startDate", item.startDate());
		params.put("endDate", item.endDate());
		params.put("scheduleConflict", item.scheduleConflict());
		params.put("feeText", item.feeText());
		params.put("feeAmount", item.feeAmount());
		params.put("feeStatus", item.feeStatus().name());
		params.put("feeConflict", item.feeConflict());
		params.put("sourceModified", item.sourceModified());
		params.put("listFetchedAt", listFetchedAt);

		int updated = jdbc.sql("""
				update source_item set content_type_id = :contentTypeId, lcls1 = :lcls1, lcls2 = :lcls2, lcls3 = :lcls3, kind = :kind,
				    title = :title, addr1 = :addr1, addr2 = :addr2, sido_code = :sidoCode, sigungu_code = :sigunguCode,
				    longitude = :longitude, latitude = :latitude, tel = :tel, image_url = :imageUrl,
				    start_date = :startDate, end_date = :endDate, schedule_conflict = :scheduleConflict,
				    fee_text = :feeText, fee_amount = :feeAmount, fee_status = :feeStatus, fee_conflict = :feeConflict,
				    source_modified = :sourceModified,
				    list_fetched_at = coalesce(cast(:listFetchedAt as timestamptz), list_fetched_at)
				where source = :source and source_id = :sourceId""").params(params).update();
		if (updated > 0) {
			return;
		}
		long placeId = jdbc.sql("insert into place (created_at) values (now()) returning id").query(Long.class).single();
		params.put("placeId", placeId);
		jdbc.sql("""
				insert into source_item (source, source_id, place_id, content_type_id, lcls1, lcls2, lcls3, kind, title, addr1, addr2,
				    sido_code, sigungu_code, longitude, latitude, tel, image_url, start_date, end_date, schedule_conflict,
				    fee_text, fee_amount, fee_status, fee_conflict, source_modified, list_fetched_at)
				values (:source, :sourceId, :placeId, :contentTypeId, :lcls1, :lcls2, :lcls3, :kind, :title, :addr1, :addr2,
				    :sidoCode, :sigunguCode, :longitude, :latitude, :tel, :imageUrl, :startDate, :endDate, :scheduleConflict,
				    :feeText, :feeAmount, :feeStatus, :feeConflict, :sourceModified, :listFetchedAt)""").params(params).update();
	}

	/**
	 * 상세를 받아야 하는 대상(docs/data.md '신선도'): 종류가 정해졌고 숨김이 아니며,
	 * 아직 받은 적이 없거나, 그 뒤로 원천이 수정됐거나, 받은 지 행사 7일·시설 30일이 된 것.
	 * 목록과 상세의 일정이 다른 것도 받는다(목록이 먼저 고쳐진 것이라 상세를 새로 받으면 대개 풀린다, 2026-12-29).
	 * 이미 끝난 행사는 날수가 찼다고 다시 받지 않는다(호출을 아낀다).
	 * 받은 적이 없는 것을 먼저, 그 안에서는 끝나는 날이 가까운 행사를 먼저 받는다.
	 */
	public List<String> itemsNeedingDetail(String source, int limit) {
		return jdbc.sql("""
				select source_id from source_item
				where source = :source and kind is not null and not hidden
				  and (detail_fetched_at is null or detail_source_modified is distinct from source_modified
				    or (schedule_conflict and detail_fetched_at < list_fetched_at)
				    or (detail_fetched_at <= now() - make_interval(days =>
				            case when kind in ('MUSEUM', 'CULTURAL_SITE') then :facilityDays else :eventDays end)
				        and (end_date is null or end_date >= (now() at time zone 'Asia/Seoul')::date)))
				order by detail_fetched_at nulls first, end_date nulls last, id limit :limit""").param("source", source)
				.param("facilityDays", (int) Freshness.detailAge(Kind.MUSEUM).toDays())
				.param("eventDays", (int) Freshness.detailAge(Kind.FESTIVAL).toDays()).param("limit", limit)
				.query(String.class).list();
	}

	/** 원천이 비표출로 돌린 대상을 숨긴다. 우리가 가진 대상만 고친다. @return 고친 행 수(없는 대상이면 0) */
	public int markHidden(String source, String sourceId) {
		return jdbc.sql("update source_item set hidden = true where source = :source and source_id = :sourceId and not hidden")
				.param("source", source).param("sourceId", sourceId).update();
	}

	public int hiddenCount(String source) {
		return jdbc.sql("select count(*) from source_item where source = :source and hidden").param("source", source).query(Integer.class).single();
	}

	/** 비표출 목록을 끝까지 받았을 때만 쓴다. 이번 목록에 없던 대상의 숨김을 푼다. @return 푼 행 수 */
	public int unhideExcept(String source, Collection<String> stillHidden) {
		if (stillHidden.isEmpty()) {
			return jdbc.sql("update source_item set hidden = false where source = :source and hidden").param("source", source).update();
		}
		return jdbc.sql("update source_item set hidden = false where source = :source and hidden and source_id not in (:ids)")
				.param("source", source).param("ids", stillHidden).update();
	}

	public List<String> itemIds(String source) {
		return jdbc.sql("select source_id from source_item where source = :source order by id").param("source", source)
				.query(String.class).list();
	}

	/** 상세 네 가지를 모두 받았다. 실패 기록은 이때만 지운다. */
	public void markDetailFetched(String source, String sourceId, OffsetDateTime now, String recheckReason) {
		jdbc.sql("""
				update source_item set detail_fetched_at = :now, detail_source_modified = source_modified,
				    last_failure_at = null, last_failure_reason = null, recheck_reason = :recheckReason
				where source = :source and source_id = :sourceId""").param("now", now).param("recheckReason", recheckReason)
				.param("source", source).param("sourceId", sourceId).update();
	}

	/** 실패 이유만 남긴다. 가공한 값은 건드리지 않는다. */
	public void markFailure(String source, String sourceId, OffsetDateTime now, String reason) {
		jdbc.sql("""
				update source_item set last_failure_at = :now, last_failure_reason = :reason
				where source = :source and source_id = :sourceId""").param("now", now).param("reason", reason)
				.param("source", source).param("sourceId", sourceId).update();
	}

	// ---- 원천끼리 잇기 ----

	/** 한 원천의 대상 전부(이름순). */
	public List<SourceItem> items(String source) {
		return jdbc.sql("select * from source_item where source = :source order by title, id")
				.param("source", source).query(CollectStore::mapItem).list();
	}

	public Optional<Long> placeId(String source, String sourceId) {
		return jdbc.sql("select place_id from source_item where source = :source and source_id = :sourceId").param("source", source)
				.param("sourceId", sourceId).query(Long.class).optional();
	}

	/** 그 place에 묶인 원천별 값 전부. */
	public List<Links.Member> members(long placeId) {
		return jdbc.sql("select * from source_item where place_id = :placeId order by id").param("placeId", placeId)
				.query((rs, rowNum) -> new Links.Member(rs.getString("source"), mapItem(rs, rowNum))).list();
	}

	/**
	 * 관리자가 정한 숨김은 옮겨 간 곳에도 이어진다(그곳에 정한 값이 없을 때만). 잇기로 숨긴 곳이 다시 나타나지 않게 한다.
	 * 옮기면서 비게 된 곳은 곧 지워지므로(deleteEmptyPlaces) 회원의 북마크도 옮겨 간 곳으로 잇는다.
	 */
	@Transactional
	public void setPlace(String source, String sourceId, long placeId) {
		Optional<Long> before = placeId(source, sourceId);
		jdbc.sql("""
				update place t set visibility = o.visibility, visibility_at = o.visibility_at
				from source_item i join place o on o.id = i.place_id
				where t.id = :placeId and i.source = :source and i.source_id = :sourceId and t.visibility is null and o.visibility is not null""")
				.param("placeId", placeId).param("source", source).param("sourceId", sourceId).update();
		jdbc.sql("update source_item set place_id = :placeId where source = :source and source_id = :sourceId")
				.param("placeId", placeId).param("source", source).param("sourceId", sourceId).update();
		before.ifPresent(old -> jdbc.sql("""
				insert into user_bookmark (user_id, place_id, saved_at) select user_id, :placeId, saved_at from user_bookmark
				where place_id = :old and not exists (select 1 from source_item where place_id = :old) on conflict do nothing""")
				.param("placeId", placeId).param("old", old).update());
	}

	public long newPlace() {
		return jdbc.sql("insert into place (created_at) values (now()) returning id").query(Long.class).single();
	}

	/** 묶으면서 비게 된 place를 지운다. place에는 번호와 만든 시각뿐이라 잃는 값이 없다. */
	public int deleteEmptyPlaces() {
		return jdbc.sql("delete from place p where not exists (select 1 from source_item i where i.place_id = p.id)").update();
	}

	// ---- 우리 대상 한 줄로 줄이기 ----

	/**
	 * 모든 place의 카드 값을 원천별 값으로 다시 만든다(규칙은 {@link PlaceSummary}). 수집이나 잇기가 끝난 뒤에 부른다.
	 * 원천을 부르지 않는다. 몇 번을 돌려도 결과가 같다.
	 *
	 * @return 다시 만든 place 수
	 */
	@Transactional
	public int refreshPlaces() {
		return refresh(null);
	}

	/** 한 곳만 다시 만든다(관리자의 재수집 뒤). */
	@Transactional
	public void refreshPlace(long placeId) {
		refresh(placeId);
	}

	/** @param only 이 곳만. null이면 모두 */
	private int refresh(Long only) {
		Map<Long, List<PlaceSummary.Entry>> byPlace = new java.util.LinkedHashMap<>();
		jdbc.sql("select * from source_item where cast(:only as bigint) is null or place_id = :only order by place_id, id").param("only", only).query((rs, rowNum) -> {
			byPlace.computeIfAbsent(rs.getLong("place_id"), id -> new java.util.ArrayList<>())
					.add(new PlaceSummary.Entry(rs.getString("source"), mapItem(rs, rowNum), rs.getBoolean("hidden")));
			return null;
		}).list();
		for (Map.Entry<Long, List<PlaceSummary.Entry>> place : byPlace.entrySet()) {
			PlaceSummary s = PlaceSummary.of(ValueReview.apply(place.getValue()));
			Map<String, Object> params = new HashMap<>();
			params.put("id", place.getKey());
			params.put("kind", s.kind() == null ? null : s.kind().name());
			params.put("title", s.title());
			params.put("region", s.region());
			params.put("addr1", s.addr1());
			params.put("addressConflict", s.addressConflict());
			params.put("longitude", s.longitude());
			params.put("latitude", s.latitude());
			params.put("tel", s.tel());
			params.put("imageUrl", s.imageUrl());
			params.put("startDate", s.startDate());
			params.put("endDate", s.endDate());
			params.put("scheduleConflict", s.scheduleConflict());
			params.put("feeStatus", s.feeStatus().name());
			params.put("feeAmount", s.feeAmount());
			params.put("feeConflict", s.feeConflict());
			params.put("hidden", s.hidden());
			jdbc.sql("""
					update place set kind = :kind, title = :title, region = :region, addr1 = :addr1, address_conflict = :addressConflict,
					    longitude = :longitude, latitude = :latitude, tel = :tel, image_url = :imageUrl,
					    start_date = :startDate, end_date = :endDate, schedule_conflict = :scheduleConflict,
					    fee_status = :feeStatus, fee_amount = :feeAmount, fee_conflict = :feeConflict, hidden = :hidden
					where id = :id""").params(params).update();
		}
		// 신선도에 쓰는 시각: 묶인 원천 가운데 가장 최근에 성공한 조회(목록이든 상세든).
		jdbc.sql("""
				update place p set last_fetched_at =
				    (select max(greatest(i.list_fetched_at, i.detail_fetched_at)) from source_item i where i.place_id = p.id)
				where cast(:only as bigint) is null or p.id = :only""").param("only", only).update();
		return byPlace.size();
	}

	private static SourceItem mapItem(ResultSet rs, int rowNum) throws SQLException {
		String kind = rs.getString("kind");
		return new SourceItem(rs.getString("source_id"), rs.getString("content_type_id"), rs.getString("lcls1"),
				rs.getString("lcls2"), rs.getString("lcls3"), kind == null ? null : Kind.valueOf(kind), rs.getString("title"),
				rs.getString("addr1"), rs.getString("addr2"), rs.getString("sido_code"), rs.getString("sigungu_code"),
				rs.getBigDecimal("longitude"), rs.getBigDecimal("latitude"), rs.getString("tel"), rs.getString("image_url"),
				rs.getObject("start_date", LocalDate.class), rs.getObject("end_date", LocalDate.class),
				rs.getBoolean("schedule_conflict"), rs.getString("fee_text"), rs.getBigDecimal("fee_amount"),
				FeeStatus.valueOf(rs.getString("fee_status")), rs.getBoolean("fee_conflict"),
				rs.getObject("source_modified", LocalDateTime.class));
	}

}
