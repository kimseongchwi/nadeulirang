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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.nadeulirang.collect.TourApiResponse.Page;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 한눈에보는문화정보 수집 한 번의 흐름. 기간 전시만 받는다.
 *
 * 흐름: ① 전시 분야 목록(realm2, realmCode=D000)을 오늘부터 석 달 뒤 달 말일까지의 기간으로 쪽마다 받아 원문과 가공한 값을 저장한다
 *       ② 상세를 받은 적이 없는 대상마다 상세(detail2)를 받아 주소·전화·요금을 채운다.
 * 선택: 예산·간격·오류 처리는 TourAPI와 같다(docs/data.md '오류 코드와 호출 예산'). 개발계정이고 하루 한도가 안내되지 않아
 *       자체 상한을 TourAPI와 같은 24시간 800회로 둔다. 실패는 기록만 하고 저장된 값을 지우지 않는다.
 */
@Component
public class CultureCollector {

	private static final Logger log = LoggerFactory.getLogger(CultureCollector.class);
	private static final String BASE = "https://apis.data.go.kr/B553457/cultureinfo/";
	private static final String SOURCE = CultureMapper.SOURCE;
	private static final String LIST = CultureMapper.LIST_OPERATION;
	private static final String DETAIL = CultureMapper.DETAIL_OPERATION;
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final DateTimeFormatter COMPACT = DateTimeFormatter.BASIC_ISO_DATE;
	private static final ObjectMapper JSON = new ObjectMapper();

	private final CollectStore store;
	private final StopSignal stop;
	private final String key;

	private int dailyLimit;
	private long lastRequestAt;
	private int calls;

	public CultureCollector(CollectStore store, StopSignal stop, @Value("${DATA_GO_KR_SERVICE_KEY:}") String key) {
		this.store = store;
		this.stop = stop;
		this.key = key.trim();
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
	 * @param listPages 받을 목록 쪽 수(끝까지 받으려면 큰 수)
	 * @param detailItems 상세를 받을 대상 수
	 * @param dailyLimit 24시간 동안 부를 수 있는 횟수(오퍼레이션 합산)
	 * @param force 지난 실행이 인증 오류로 끝났어도 다시 부른다(사람이 키와 기간을 확인한 뒤에 쓴다)
	 */
	public synchronized Result run(int listPages, int detailItems, int dailyLimit, boolean force) {
		this.dailyLimit = dailyLimit;
		this.calls = 0;
		int listRows = 0;
		int details = 0;
		try {
			Optional<String> last = store.lastResultCode(SOURCE);
			if (!force && last.isPresent() && new SourceException(last.get()).stopsSource()) {
				throw new Stop("지난 실행이 오류 " + last.get() + "로 끝났다. 키와 활용 기간을 확인한 뒤 force로 다시 실행한다");
			}
			listRows = collectList(listPages);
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
	 * 관리자가 고른 한 대상의 상세만 다시 받는다(호출 1회). 날수와 상관없이 받지만 24시간 상한은 지킨다.
	 *
	 * @return 다 받았으면 null, 아니면 까닭
	 */
	public synchronized String recollect(String sourceId, int dailyLimit) {
		this.dailyLimit = dailyLimit;
		this.calls = 0;
		try {
			Optional<String> last = store.lastResultCode(SOURCE);
			if (last.isPresent() && new SourceException(last.get()).stopsSource()) {
				throw new Stop("지난 실행이 오류 " + last.get() + "로 끝났다");
			}
			return collectDetail(sourceId) ? null : "상세를 받지 못했다";
		}
		catch (Stop stop) {
			return stop.getMessage();
		}
	}

	/** 원천을 부르지 않고, 저장해 둔 원문으로 가공한 값을 다시 만든다. 가공 규칙을 고친 뒤에 쓴다. */
	public int reprocess() {
		List<String> ids = store.itemIds(SOURCE);
		for (String sourceId : ids) {
			store.saveItem(SOURCE, item(sourceId), null);
		}
		return ids.size();
	}

	private int collectList(int maxPages) {
		LocalDate today = LocalDate.now(SEOUL);
		int rows = 0;
		for (int pageNo = 1; pageNo <= maxPages; pageNo++) {
			Map<String, String> params = new LinkedHashMap<>();
			params.put("realmCode", "D000");
			// 이 기간과 하루라도 겹치는 전시가 온다(2026-12-20 확인: 2018년에 시작해 2030년에 끝나는 전시도 왔다).
			params.put("from", today.format(COMPACT));
			params.put("to", today.withDayOfMonth(1).plusMonths(3).minusDays(1).format(COMPACT));
			params.put("PageNo", String.valueOf(pageNo));
			params.put("numOfrows", String.valueOf(TourApiResponse.MAX_ROWS));
			Page page;
			try {
				page = call(LIST, params);
			}
			catch (SourceException e) {
				// 남은 쪽은 다음 실행에서 다시 받는다. 이미 저장된 값은 그대로다.
				log.warn("문화정보 목록 {}쪽 실패: {}", pageNo, e.code());
				return rows;
			}
			OffsetDateTime now = OffsetDateTime.now();
			for (JsonNode row : page.items()) {
				String sourceId = TourApiResponse.text(row, "seq");
				if (sourceId == null || !sourceId.matches("[0-9]{1,12}")) {
					continue;
				}
				// 이미 끝난 전시는 새로 담지 않는다. 이미 저장된 것은 지우지 않는다.
				Optional<LocalDate> end = Dates.parse(TourApiResponse.text(row, "endDate"));
				if (end.isPresent() && end.get().isBefore(today)) {
					continue;
				}
				store.saveRecord(SOURCE, LIST, sourceId, row.toString(), null, now);
				store.saveItem(SOURCE, item(sourceId), now);
				rows++;
			}
			if (page.items().isEmpty() || pageNo * TourApiResponse.MAX_ROWS >= page.totalCount()) {
				break;
			}
		}
		return rows;
	}

	/** @return 상세를 받았으면 true */
	private boolean collectDetail(String sourceId) {
		Page page;
		try {
			page = call(DETAIL, Map.of("seq", sourceId));
		}
		catch (SourceException e) {
			// 실패 이유만 남긴다. 가공한 값은 건드리지 않는다.
			store.markFailure(SOURCE, sourceId, OffsetDateTime.now(), e.code());
			log.warn("문화정보 상세 {} 실패: {}", sourceId, e.code());
			return false;
		}
		OffsetDateTime now = OffsetDateTime.now();
		if (!page.items().isEmpty()) {
			store.saveRecord(SOURCE, DETAIL, sourceId, page.items().get(0).toString(), null, now);
			store.saveItem(SOURCE, item(sourceId), null);
		}
		// 정상 0건이면 원문을 덮어쓰지 않으므로 전에 받은 상세는 그대로 남는다. 다시 확인할 것으로 표시한다.
		store.markDetailFetched(SOURCE, sourceId, now, page.items().isEmpty() ? "EMPTY_DETAIL" : null);
		return true;
	}

	private SourceItem item(String sourceId) {
		return CultureMapper.toItem(sourceId, rows(sourceId, LIST), rows(sourceId, DETAIL));
	}

	private List<JsonNode> rows(String sourceId, String operation) {
		return store.payloads(SOURCE, sourceId, operation).stream().map(JSON::readTree).toList();
	}

	/** 예산을 확인하고, 1초 간격을 지켜 부르고, 결과가 무엇이든 호출 기록을 남긴다. */
	private Page call(String operation, Map<String, String> params) {
		if (stop.requested()) {
			throw new Stop(StopSignal.REASON);
		}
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
			Page page = CultureResponse.parse(SourceHttp.get(BASE + operation, key, params));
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
