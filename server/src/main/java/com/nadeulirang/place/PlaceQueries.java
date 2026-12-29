package com.nadeulirang.place;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.nadeulirang.collect.Extras;
import com.nadeulirang.collect.Freshness;
import com.nadeulirang.collect.Hiding;
import com.nadeulirang.collect.Kind;
import com.nadeulirang.collect.Periods;
import com.nadeulirang.collect.Periods.Period;
import com.nadeulirang.collect.Regions;
import com.nadeulirang.collect.Texts;
import com.nadeulirang.collect.ValueReview;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 화면이 쓰는 조회. 저장해 둔 값만 읽고 원천은 부르지 않는다.
 *
 * 흐름: 조건 → place 테이블(카드 값)을 거르고 정렬해 한 쪽 분량을 준다. 상세는 place 한 곳과 거기 묶인 원천별 값(source_item)이다.
 * 선택(docs/data.md '조회 규칙'): 검토 대기(종류 없음)·숨김·끝난 행사는 목록에 내지 않는다. 박물관·문화관광지는 날짜 조건과 상관없이 나온다.
 *       기간(진행 중 등)과 오래됨 표시는 저장하지 않고 응답을 만들 때 계산한다.
 */
@Repository
public class PlaceQueries {

	/** 묻는 조건. 비어 있는 것은 그 조건이 없다는 뜻이다. */
	public record Search(LocalDate from, LocalDate to, boolean soon, String region, Set<Kind> kinds, boolean free, String q, Sort sort,
			BigDecimal latitude, BigDecimal longitude, Integer within, int offset, int limit) {
	}

	public enum Sort {
		ENDING, STARTING, NAME, NEAR, LATEST, DAILY
	}

	/** 검색어가 이름에 들어 있는가. */
	private static final String NAME_MATCH = "replace(title, ' ', '') ilike :q escape '\\'";

	/**
	 * 요금 안내 글이 있는가. 원천의 요금이 문장이라 금액·무료를 확정하지 못했어도(UNKNOWN) 읽을 글은 있는 곳이다.
	 * 목록이 '요금 미확인' 대신 '요금은 상세에서'로 적게 한다. 문장을 해석하지 않고, 숫자나 '무료'·'유료'·'상이'·'별도'가 들어 있는지만 본다
	 * ('-', '미정', '홈페이지 참고'는 안내로 치지 않는다).
	 */
	private static final String FEE_NOTED = """
			exists (select 1 from source_item s where s.place_id = place.id and s.fee_text ~ '[0-9]|무료|유료|상이|별도')""";

	/** 목록 카드 한 장. */
	public record Card(long id, Kind kind, String title, String region, String regionName, String addr1, boolean addressConflict,
			String imageUrl, LocalDate startDate, LocalDate endDate, boolean scheduleConflict, Period period, String feeStatus,
			BigDecimal feeAmount, boolean feeConflict, boolean feeNoted, Integer distanceMeters, boolean stale) {
	}

	public record Page(int total, List<Card> items, Integer nextOffset) {
	}

	/**
	 * 수집 상태. 목록 위쪽의 '갱신 지연' 안내와 더보기·데이터 출처의 업데이트 날짜에 쓴다.
	 *
	 * @param eventsCheckedAt 축제·행사·전시 가운데 가장 최근에 받은 시각. 하나도 없으면 null
	 * @param eventsStale 그 시각이 행사 기준(48시간)을 넘었는가. 수집이 멈추면 참이 된다
	 * @param sources 원천마다 마지막으로 받은 시각. 받은 적 없는 원천은 없다
	 */
	public record Status(OffsetDateTime eventsCheckedAt, boolean eventsStale, List<SourceCheck> sources) {
	}

	/** 한 원천에서 목록이나 상세를 마지막으로 받은 시각. 그 원천의 모든 대상을 그때 받았다는 뜻은 아니다. */
	public record SourceCheck(String source, OffsetDateTime checkedAt) {
	}

	/** 한 원천이 이 대상에 대해 말한 값. 상세에서 출처와 함께 보여 준다. */
	public record SourceValue(String source, String sourceName, String title, String addr1, String addr2, String tel, LocalDate startDate,
			LocalDate endDate, boolean scheduleConflict, String feeText, String feeStatus, BigDecimal feeAmount, boolean feeConflict,
			LocalDateTime sourceModified, OffsetDateTime fetchedAt, boolean stale, Extras extras) {

		SourceValue withExtras(Extras extras) {
			return new SourceValue(source, sourceName, title, addr1, addr2, tel, startDate, endDate, scheduleConflict, feeText, feeStatus,
					feeAmount, feeConflict, sourceModified, fetchedAt, stale, extras);
		}

		/** 공식 자료로 확인해 틀렸다고 정한 값을 비운다(ValueReview). 요금을 비우면 같은 원천의 청소년·어린이 요금도 비운다. */
		SourceValue without(Set<ValueReview.Field> fields) {
			boolean address = fields.contains(ValueReview.Field.ADDRESS);
			boolean fee = fields.contains(ValueReview.Field.FEE);
			boolean schedule = fields.contains(ValueReview.Field.SCHEDULE);
			return new SourceValue(source, sourceName, title, address ? null : addr1, address ? null : addr2, tel, schedule ? null : startDate,
					schedule ? null : endDate, !schedule && scheduleConflict, fee ? null : feeText, fee ? "UNKNOWN" : feeStatus,
					fee ? null : feeAmount, !fee && feeConflict, sourceModified, fetchedAt, stale, fee ? extras.withoutFee() : extras);
		}
	}

	public record Detail(Card card, BigDecimal longitude, BigDecimal latitude, String tel, boolean hidden, OffsetDateTime lastFetchedAt,
			List<SourceValue> sources) {
	}

	private static final Map<String, String> SOURCE_NAMES = Map.of("TOURAPI", "한국관광공사 TourAPI", "MUSEUM_STD",
			"전국박물관미술관정보표준데이터", "FESTIVAL_STD", "전국문화축제표준데이터", "CULTURE_INFO", "한눈에보는문화정보", "KCISA_EXHIBITION", "전시정보(통합)");

	/** 거리(m). 좌표 두 쌍 사이를 구 위의 거리로 잰다(하버사인). */
	private static final String DISTANCE = """
			(6371000 * 2 * asin(sqrt(power(sin(radians(latitude::float8 - :lat) / 2), 2)
			    + cos(radians(:lat)) * cos(radians(latitude::float8)) * power(sin(radians(longitude::float8 - :lng) / 2), 2))))""";

	private final JdbcClient jdbc;
	private final ObjectMapper json;

	public PlaceQueries(JdbcClient jdbc, ObjectMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	public Page list(Search search) {
		LocalDate today = Periods.today(java.time.Instant.now());
		OffsetDateTime now = OffsetDateTime.now();
		Map<String, Object> params = new HashMap<>();
		params.put("today", today);
		StringBuilder where = new StringBuilder("where kind is not null and not hidden and not " + Hiding.SQL);
		if (!search.kinds().isEmpty()) {
			where.append(" and kind in (:kinds)");
			params.put("kinds", search.kinds().stream().map(Kind::name).toList());
		}
		if (search.region() != null) {
			where.append(" and region = :region");
			params.put("region", search.region());
		}
		if (search.free()) {
			// 원천끼리 요금이 다른 곳은 무료로 치지 않는다.
			where.append(" and fee_status = 'FREE' and not fee_conflict");
		}
		if (search.q() != null) {
			// 이름과 주소에서 찾는다(2026-12-24 결정: '용산구', '경주'처럼 동네 이름으로도 찾는다). 띄어쓰기를 빼고 견주고, %와 _는 글자 그대로 찾는다.
			where.append(" and (" + NAME_MATCH + " or replace(coalesce(addr1, ''), ' ', '') ilike :q escape '\\')");
			params.put("q", "%" + search.q().replace(" ", "").replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
		}
		String permanent = "kind in ('MUSEUM', 'CULTURAL_SITE')";
		if (search.soon()) {
			// 곧 시작: 기준일 다음 날부터 14일 뒤까지 시작하는 것. 늘 여는 곳은 해당하지 않는다.
			where.append(" and not ").append(permanent).append(" and start_date > cast(:base as date) and start_date <= cast(:base as date) + 14");
			params.put("base", search.from() != null ? search.from() : today);
		}
		else if (search.from() != null || search.to() != null) {
			// 그 기간과 하루라도 겹치는 것. 날짜를 모르는 행사는 '그날 연다'고 할 수 없어 뺀다. 끝난 것도 뺀다.
			where.append(" and (").append(permanent)
					.append(" or (start_date <= :to and end_date >= :from and end_date >= :today))");
			params.put("from", search.from() != null ? search.from() : search.to());
			params.put("to", search.to() != null ? search.to() : search.from());
		}
		else {
			// 날짜 조건이 없으면 끝난 것만 뺀다. 날짜를 모르는 행사는 '일정 미확인'으로 나온다.
			where.append(" and (").append(permanent).append(" or end_date is null or end_date >= :today)");
		}
		boolean located = search.latitude() != null && search.longitude() != null;
		if (located) {
			params.put("lat", search.latitude().doubleValue());
			params.put("lng", search.longitude().doubleValue());
		}
		if (search.sort() == Sort.NEAR || search.within() != null) {
			// 좌표가 없는 곳은 가까운 순 목록과 '내 주변'에 나오지 않는다.
			where.append(" and longitude is not null and latitude is not null");
		}
		if (located && search.within() != null) {
			where.append(" and ").append(DISTANCE).append(" <= :within");
			params.put("within", search.within().doubleValue());
		}
		String distance = located ? "case when longitude is null or latitude is null then null else " + DISTANCE + " end" : "null::float8";
		String order = switch (search.sort()) {
			case NEAR -> "distance, id";
			case STARTING -> "start_date nulls last, title, id";
			case NAME -> "title nulls last, id";
			// 홈: 축제를 먼저, 그 안에서는 최근에 시작한 것부터. 곧 끝나는 순이면 오늘 끝나는 것만 맨 앞에 몰린다.
			case LATEST -> "(kind = 'FESTIVAL') desc, start_date desc nulls last, end_date, id";
			// 홈의 언제 가도 좋은 곳: 사진 있는 곳을 먼저, 그 안에서는 날마다 다르게 섞는다. 같은 날에는 누가 언제 열어도 순서가 같다.
			case DAILY -> "(image_url is null), md5(id::text || cast(:today as date)::text), id";
			// 곧 끝나는 순. 기간이 있는 것이 먼저, 늘 여는 곳과 날짜를 모르는 것은 뒤에 이름순이다.
			case ENDING -> "end_date nulls last, title, id";
		};
		if (search.q() != null) {
			// 이름이 맞는 곳을 먼저 보인다. 주소만 맞는 곳이 이름으로 찾던 결과를 밀어내지 않게 한다.
			order = "(" + NAME_MATCH + ") desc, " + order;
		}
		int total = jdbc.sql("select count(*) from place " + where).params(params).query(Integer.class).single();
		params.put("limit", search.limit());
		params.put("offset", search.offset());
		List<Card> items = jdbc.sql("select *, " + FEE_NOTED + " as fee_noted, " + distance + " as distance from place " + where + " order by " + order
				+ " limit :limit offset :offset").params(params).query((rs, rowNum) -> card(rs, today, now)).list();
		int next = search.offset() + items.size();
		return new Page(total, items, next < total ? next : null);
	}

	/** 북마크한 곳들의 카드. 상세에서 볼 수 있는 곳만 준다(끝난 행사는 주고, 숨긴 곳은 {@link #detail}과 같이 뺀다). */
	public Map<Long, Card> cards(Collection<Long> ids) {
		if (ids.isEmpty()) {
			return Map.of();
		}
		LocalDate today = Periods.today(java.time.Instant.now());
		OffsetDateTime now = OffsetDateTime.now();
		return jdbc.sql("select *, " + FEE_NOTED + " as fee_noted, null::float8 as distance from place where id in (:ids) and kind is not null and not "
				+ Hiding.SQL).param("ids", ids).param("today", today).query((rs, rowNum) -> card(rs, today, now)).list().stream()
				.collect(Collectors.toMap(Card::id, card -> card));
	}

	/**
	 * 행사 정보가 늦어지고 있는지. 한 곳씩의 '갱신 지연'(카드의 stale)과 달리, 가장 최근에 받은 행사도 48시간을 넘었으면
	 * 수집 자체가 멈춘 것으로 본다. 숨긴 곳은 세지 않는다.
	 */
	public Status status() {
		OffsetDateTime last = jdbc.sql("""
				select max(last_fetched_at) from place
				where kind in ('FESTIVAL', 'EVENT', 'EXHIBITION') and not hidden""")
				.query((rs, rowNum) -> rs.getObject(1, OffsetDateTime.class)).optional().orElse(null);
		List<SourceCheck> sources = jdbc.sql("""
				select source, max(greatest(list_fetched_at, detail_fetched_at)) as checked_at from source_item
				group by source having max(greatest(list_fetched_at, detail_fetched_at)) is not null order by source""")
				.query((rs, rowNum) -> new SourceCheck(rs.getString("source"), rs.getObject("checked_at", OffsetDateTime.class))).list();
		return new Status(last, Freshness.stale(Kind.FESTIVAL, last, OffsetDateTime.now()), sources);
	}

	/** 검토 대기(종류 없음)인 곳은 없는 것으로 본다. 원천이 비표출로 돌린 곳은 주되 hidden으로 알린다(저장해 둔 사람이 열 수 있다).
	 * 관리자가 숨겼거나 끝난 지 6개월이 지난 곳은 없는 곳이다({@link Hiding}). */
	public Optional<Detail> detail(long id) {
		LocalDate today = Periods.today(java.time.Instant.now());
		OffsetDateTime now = OffsetDateTime.now();
		return jdbc.sql("select *, " + FEE_NOTED + " as fee_noted, null::float8 as distance from place where id = :id and kind is not null and not "
				+ Hiding.SQL).param("id", id).param("today", today)
				.query((rs, rowNum) -> new Detail(card(rs, today, now), rs.getBigDecimal("longitude"), rs.getBigDecimal("latitude"),
						tel(rs.getString("tel")), rs.getBoolean("hidden"), rs.getObject("last_fetched_at", OffsetDateTime.class), List.of()))
				.optional().map(detail -> new Detail(detail.card(), detail.longitude(), detail.latitude(), detail.tel(), detail.hidden(),
						detail.lastFetchedAt(), sources(id, detail.card().kind(), now)));
	}

	/**
	 * 원천별 값. 원문에서 꺼내는 값(extras)은 이 조회가 끝난 뒤에 따로 읽는다(2026-12-24).
	 *
	 * 문제: 행을 읽는 도중에 원문을 읽는 조회를 또 열면 요청 하나가 DB 연결을 둘 쥔다. 상세를 10곳 넘게 한꺼번에 열면
	 *       모두 첫 연결을 쥔 채 둘째 연결을 기다려(연결은 10개) 30초 뒤 500으로 끝났다.
	 * 흐름: 행을 모두 읽어 연결을 돌려준 다음, 행마다 원문을 읽는다. 한 요청은 한 번에 연결 하나만 쓴다.
	 */
	private List<SourceValue> sources(long placeId, Kind kind, OffsetDateTime now) {
		record Row(SourceValue value, String sourceId, ValueReview.Claim claim) {
		}
		// TourAPI를 먼저 보여 준다.
		List<Row> rows = jdbc.sql("""
				select *, greatest(list_fetched_at, detail_fetched_at) as fetched_at from source_item
				where place_id = :placeId order by (source <> 'TOURAPI'), id""").param("placeId", placeId).query((rs, rowNum) -> {
			OffsetDateTime fetchedAt = rs.getObject("fetched_at", OffsetDateTime.class);
			return new Row(new SourceValue(rs.getString("source"), SOURCE_NAMES.getOrDefault(rs.getString("source"), rs.getString("source")),
					rs.getString("title"), rs.getString("addr1"), rs.getString("addr2"), tel(rs.getString("tel")),
					rs.getObject("start_date", LocalDate.class), rs.getObject("end_date", LocalDate.class),
					rs.getBoolean("schedule_conflict"), Texts.plain(rs.getString("fee_text")), rs.getString("fee_status"),
					rs.getBigDecimal("fee_amount"), rs.getBoolean("fee_conflict"), rs.getObject("source_modified", LocalDateTime.class),
					fetchedAt, Freshness.stale(kind, fetchedAt, now), null), rs.getString("source_id"),
					new ValueReview.Claim(rs.getString("source"), rs.getString("source_id"), rs.getString("addr1"), rs.getString("fee_text"),
							rs.getObject("start_date") == null || rs.getObject("end_date") == null ? null
									: rs.getObject("start_date", LocalDate.class) + "~" + rs.getObject("end_date", LocalDate.class)));
		}).list();
		List<Set<ValueReview.Field>> rejected = ValueReview.rejected(rows.stream().map(Row::claim).toList());
		List<SourceValue> values = new ArrayList<>();
		for (int i = 0; i < rows.size(); i++) {
			Row row = rows.get(i);
			values.add(row.value().withExtras(extras(row.value().source(), row.sourceId())).without(rejected.get(i)));
		}
		return values;
	}

	/**
	 * 상세에만 쓰는 값(운영시간·소개 등)을 저장해 둔 원문에서 꺼낸다. 원천 API는 부르지 않는다.
	 * 같은 오퍼레이션의 원문이 여러 개면 받은 순서대로 넘기고, 무엇을 쓸지는 {@link Extras}가 정한다.
	 */
	private Extras extras(String source, String sourceId) {
		Map<String, List<JsonNode>> records = new HashMap<>();
		jdbc.sql("""
				select operation, payload::text as payload from source_record
				where source = :source and source_id = :sourceId order by last_fetched_at, id""").param("source", source)
				.param("sourceId", sourceId)
				.query((rs, rowNum) -> records.computeIfAbsent(rs.getString("operation"), key -> new ArrayList<>())
						.add(json.readTree(rs.getString("payload"))))
				.list();
		return Extras.of(source, records);
	}

	/** 전화 값에 태그가 한 번 더 감싸여 오는 곳이 있다("1899-5566 &lt;br/&gt;※ 단체문의…"). 두 번 다듬어 글자와 줄바꿈만 남긴다. */
	private static String tel(String raw) {
		return Texts.plain(Texts.plain(raw));
	}

	private static Card card(ResultSet rs, LocalDate today, OffsetDateTime now) throws SQLException {
		Kind kind = Kind.valueOf(rs.getString("kind"));
		LocalDate start = rs.getObject("start_date", LocalDate.class);
		LocalDate end = rs.getObject("end_date", LocalDate.class);
		double distance = rs.getDouble("distance");
		// 거리는 100m 단위로만 준다. 받은 위치가 약 100m로 뭉개져 있어 그보다 자세한 값은 뜻이 없다.
		Integer meters = rs.wasNull() ? null : (int) (Math.round(distance / 100) * 100);
		return new Card(rs.getLong("id"), kind, rs.getString("title"), rs.getString("region"), Regions.name(rs.getString("region")),
				rs.getString("addr1"), rs.getBoolean("address_conflict"), rs.getString("image_url"), start, end,
				rs.getBoolean("schedule_conflict"), Periods.of(kind, start, end, today), rs.getString("fee_status"),
				rs.getBigDecimal("fee_amount"), rs.getBoolean("fee_conflict"), rs.getBoolean("fee_noted"), meters,
				Freshness.stale(kind, rs.getObject("last_fetched_at", OffsetDateTime.class), now));
	}

}
