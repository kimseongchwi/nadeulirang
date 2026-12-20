package com.nadeulirang.collect;

import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.nadeulirang.collect.TourApiResponse.Page;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * TourAPI 수집 한 번의 흐름.
 *
 * 흐름: ① 목록 세 가지(행사·박물관·문화관광지)를 쪽마다 받아 원문과 가공한 값을 저장한다
 *       ② 상세가 필요한 대상마다 상세 네 가지를 받아 원문을 저장하고 일정·요금을 다시 가공한다.
 * 선택(docs/data.md '오류 코드와 호출 예산'): 한 번에 하나씩, 요청 시작 간격 1초 이상, 24시간에 정해진 횟수까지만 부른다.
 *       실패는 기록만 하고 저장된 값을 지우지 않는다. 한도·인증 오류가 나오면 그 자리에서 끝낸다.
 */
@Component
public class TourApiCollector {

	private static final Logger log = LoggerFactory.getLogger(TourApiCollector.class);
	private static final String SOURCE = TourApiMapper.SOURCE;
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final DateTimeFormatter COMPACT = DateTimeFormatter.BASIC_ISO_DATE;
	private static final ObjectMapper JSON = new ObjectMapper();
	private static final List<String> LIST_OPERATIONS = List.of("searchFestival2", "areaBasedList2");
	private static final List<String> DETAIL_OPERATIONS = List.of("detailCommon2", "detailIntro2", "detailInfo2", "detailImage2");

	private final TourApiClient client;
	private final CollectStore store;

	private int dailyLimit;
	private long lastRequestAt;
	private int calls;

	public TourApiCollector(TourApiClient client, CollectStore store) {
		this.client = client;
		this.store = store;
	}

	/** 실행 결과 요약. stoppedBy는 중간에 끝낸 이유(없으면 null)다. */
	public record Result(int calls, int listRows, int detailItems, String stoppedBy) {
	}

	/** 이번 실행을 끝내야 할 때 던진다. */
	private static final class Stop extends RuntimeException {
		Stop(String reason) {
			super(reason);
		}
	}

	/**
	 * @param listPages 목록 범위마다 받을 쪽 수(끝까지 받으려면 큰 수)
	 * @param detailItems 상세를 받을 대상 수
	 * @param dailyLimit 24시간 동안 부를 수 있는 횟수(오퍼레이션 합산)
	 * @param force 지난 실행이 인증 오류로 끝났어도 다시 부른다(사람이 키와 기간을 확인한 뒤에 쓴다)
	 */
	public Result run(int listPages, int detailItems, int dailyLimit, boolean force) {
		this.dailyLimit = dailyLimit;
		this.calls = 0;
		int listRows = 0;
		int details = 0;
		try {
			Optional<String> last = store.lastResultCode(SOURCE);
			if (!force && last.isPresent() && new SourceException(last.get()).stopsSource()) {
				throw new Stop("지난 실행이 오류 " + last.get() + "로 끝났다. 키와 활용 기간을 확인한 뒤 force로 다시 실행한다");
			}
			for (Map<String, String> scope : listScopes(LocalDate.now(SEOUL))) {
				listRows += collectList(scope, listPages);
			}
			for (String sourceId : store.itemsNeedingDetail(SOURCE, detailItems)) {
				if (collectDetail(sourceId)) {
					details++;
				}
			}
			return new Result(calls, listRows, details, null);
		}
		catch (Stop stop) {
			return new Result(calls, listRows, details, stop.getMessage());
		}
	}

	/**
	 * 원천을 부르지 않고, 저장해 둔 원문으로 가공한 값을 처음부터 다시 만든다. 가공 규칙을 고친 뒤에 쓴다.
	 * 원문을 지우지 않고 남겨 두었기 때문에 할 수 있는 일이다.
	 *
	 * @return 다시 가공한 대상 수
	 */
	public int reprocess() {
		int count = 0;
		for (String sourceId : store.itemIds(SOURCE)) {
			JsonNode listRow = store.latestPayload(SOURCE, sourceId, LIST_OPERATIONS).map(JSON::readTree).orElse(null);
			if (listRow != null) {
				store.saveItem(SOURCE, TourApiMapper.toItem(null, listRow, latestIntro(sourceId)), null);
				count++;
			}
		}
		return count;
	}

	/** 목록 범위 세 가지(docs/data.md '목록 범위'). 첫 항목 "operation"은 오퍼레이션 이름이고 나머지는 조건이다. */
	static List<Map<String, String>> listScopes(LocalDate today) {
		LocalDate firstOfMonth = today.withDayOfMonth(1);
		Map<String, String> events = new LinkedHashMap<>();
		events.put("operation", "searchFestival2");
		events.put("eventStartDate", firstOfMonth.minusYears(1).format(COMPACT));
		events.put("eventEndDate", firstOfMonth.plusMonths(3).minusDays(1).format(COMPACT));
		Map<String, String> museums = new LinkedHashMap<>();
		museums.put("operation", "areaBasedList2");
		museums.put("contentTypeId", "14");
		museums.put("lclsSystm1", "VE");
		museums.put("lclsSystm2", "VE07");
		museums.put("lclsSystm3", "VE070100");
		Map<String, String> sites = new LinkedHashMap<>();
		sites.put("operation", "areaBasedList2");
		sites.put("contentTypeId", "12");
		sites.put("lclsSystm1", "HS");
		return List.of(events, museums, sites);
	}

	private int collectList(Map<String, String> scope, int maxPages) {
		Map<String, String> params = new LinkedHashMap<>(scope);
		String operation = params.remove("operation");
		LocalDate today = LocalDate.now(SEOUL);
		int rows = 0;
		for (int pageNo = 1; pageNo <= maxPages; pageNo++) {
			params.put("numOfRows", String.valueOf(TourApiResponse.MAX_ROWS));
			params.put("pageNo", String.valueOf(pageNo));
			Page page;
			try {
				page = call(operation, params);
			}
			catch (SourceException e) {
				// 이 범위는 다음 실행에서 다시 받는다. 이미 저장된 값은 그대로다.
				log.warn("목록 {} {}쪽 실패: {}", operation, pageNo, e.code());
				return rows;
			}
			OffsetDateTime now = OffsetDateTime.now();
			for (JsonNode row : page.items()) {
				String sourceId = TourApiMapper.text(row, "contentid");
				if (sourceId == null || sourceId.isBlank()) {
					continue;
				}
				// 이미 끝난 행사는 새로 담지 않는다(상세 호출을 아낀다). 이미 저장된 것은 지우지 않는다.
				Optional<LocalDate> end = Dates.parse(TourApiMapper.text(row, "eventenddate"));
				if (end.isPresent() && end.get().isBefore(today)) {
					continue;
				}
				store.saveRecord(SOURCE, operation, sourceId, row.toString(), TourApiMapper.modified(TourApiMapper.text(row, "modifiedtime")), now);
				SourceItem existing = store.findItem(SOURCE, sourceId).orElse(null);
				store.saveItem(SOURCE, TourApiMapper.toItem(existing, row, latestIntro(sourceId)), now);
				rows++;
			}
			if (page.items().isEmpty() || pageNo * TourApiResponse.MAX_ROWS >= page.totalCount()) {
				break;
			}
		}
		return rows;
	}

	/** @return 상세 네 가지를 모두 받았으면 true */
	private boolean collectDetail(String sourceId) {
		SourceItem existing = store.findItem(SOURCE, sourceId).orElseThrow();
		JsonNode intro = null;
		boolean introEmpty = false;
		try {
			for (String operation : DETAIL_OPERATIONS) {
				Map<String, String> params = new LinkedHashMap<>();
				params.put("contentId", sourceId);
				if (operation.equals("detailIntro2") || operation.equals("detailInfo2")) {
					params.put("contentTypeId", existing.contentTypeId());
				}
				if (operation.equals("detailImage2")) {
					params.put("imageYN", "Y");
					params.put("numOfRows", String.valueOf(TourApiResponse.MAX_ROWS));
					params.put("pageNo", "1");
				}
				Page page = call(operation, params);
				if (page.items().isEmpty()) {
					// 정상 0건이다. 원문을 덮어쓰지 않으므로 전에 받은 상세는 그대로 남는다.
					introEmpty |= operation.equals("detailIntro2");
					continue;
				}
				store.saveRecord(SOURCE, operation, sourceId, JSON.createArrayNode().addAll(page.items()).toString(), null, OffsetDateTime.now());
				if (operation.equals("detailIntro2")) {
					intro = page.items().get(0);
				}
			}
		}
		catch (SourceException e) {
			// 실패 이유만 남긴다. 앞서 성공한 오퍼레이션의 원문은 남고, 가공한 값은 건드리지 않는다.
			store.markFailure(SOURCE, sourceId, OffsetDateTime.now(), e.code());
			log.warn("상세 {} 실패: {}", sourceId, e.code());
			return false;
		}
		JsonNode listRow = store.latestPayload(SOURCE, sourceId, LIST_OPERATIONS).map(JSON::readTree).orElse(null);
		store.saveItem(SOURCE, TourApiMapper.toItem(existing, listRow, intro), null);
		store.markDetailFetched(SOURCE, sourceId, OffsetDateTime.now(), introEmpty ? "EMPTY_DETAIL" : null);
		return true;
	}

	/** 전에 받아 둔 소개의 첫 행(없으면 null). 목록을 다시 받을 때 일정·요금을 함께 견주기 위해 쓴다. */
	private JsonNode latestIntro(String sourceId) {
		return store.latestPayload(SOURCE, sourceId, List.of("detailIntro2")).map(JSON::readTree).map(rows -> rows.get(0)).orElse(null);
	}

	/** 예산을 확인하고, 1초 간격을 지켜 부르고, 결과가 무엇이든 호출 기록을 남긴다. */
	private Page call(String operation, Map<String, String> params) {
		if (store.callsSince(SOURCE, OffsetDateTime.now().minusHours(24)) >= dailyLimit) {
			throw new Stop("24시간 호출 상한 " + dailyLimit + "회에 닿았다");
		}
		long wait = 1000 - (System.currentTimeMillis() - lastRequestAt);
		if (wait > 0) {
			try {
				Thread.sleep(Duration.ofMillis(wait));
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new Stop("중단됨");
			}
		}
		lastRequestAt = System.currentTimeMillis();
		calls++;
		OffsetDateTime at = OffsetDateTime.now();
		String shown = params.entrySet().stream().map(p -> p.getKey() + "=" + p.getValue()).collect(Collectors.joining("&"));
		try {
			Page page = TourApiResponse.parse(client.get(operation, params));
			store.recordCall(SOURCE, operation, shown, at, page.items().isEmpty() ? "EMPTY" : "OK", null, page.totalCount(), page.items().size());
			return page;
		}
		catch (SourceException e) {
			store.recordCall(SOURCE, operation, shown, at, "ERROR", e.code(), null, null);
			if (e.stopsRun()) {
				throw new Stop("원천 오류 " + e.code());
			}
			throw e;
		}
	}

}
