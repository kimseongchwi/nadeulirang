package com.nadeulirang.collect;

import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.nadeulirang.collect.TourApiResponse.Page;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 전국박물관미술관정보표준데이터 수집 한 번의 흐름.
 *
 * 흐름: 전국 목록을 20행씩 쪽마다 받는다 → 행마다 원문을 저장한다 → 그 쪽에 나온 시설마다, 저장된 원문 전부로 값을 다시 가공한다.
 *       이 원천은 목록이 곧 전부라서 상세 호출이 없다.
 * 선택: 같은 시설의 행이 다른 쪽에 흩어져 있어도 되도록, 받은 행 하나가 아니라 그 시설의 원문 전부를 보고 가공한다.
 *       예산·간격·오류 처리는 TourAPI와 같다(docs/data.md '오류 코드와 호출 예산'). 상한만 다르다(24시간 8,000회).
 */
@Component
public class MuseumCollector {

	private static final Logger log = LoggerFactory.getLogger(MuseumCollector.class);
	private static final String SOURCE = MuseumMapper.SOURCE;
	private static final String OPERATION = MuseumMapper.OPERATION;
	private static final ObjectMapper JSON = new ObjectMapper();

	private final StandardClient client;
	private final CollectStore store;

	private long lastRequestAt;

	public MuseumCollector(StandardClient client, CollectStore store) {
		this.client = client;
		this.store = store;
	}

	/** 실행 결과 요약. stoppedBy는 중간에 끝낸 이유(없으면 null)다. */
	public record Result(int calls, int rows, int items, String stoppedBy) {
	}

	/**
	 * @param listPages 받을 쪽 수(끝까지 받으려면 큰 수)
	 * @param dailyLimit 24시간 동안 부를 수 있는 횟수
	 * @param force 지난 실행이 인증 오류로 끝났어도 다시 부른다(사람이 키와 기간을 확인한 뒤에 쓴다)
	 */
	public Result run(int listPages, int dailyLimit, boolean force) {
		int calls = 0;
		int rows = 0;
		Set<String> seen = new LinkedHashSet<>();
		Optional<String> last = store.lastResultCode(SOURCE);
		if (!force && last.isPresent() && new SourceException(last.get()).stopsSource()) {
			return new Result(0, 0, 0, "지난 실행이 오류 " + last.get() + "로 끝났다. 키와 활용 기간을 확인한 뒤 force로 다시 실행한다");
		}
		for (int pageNo = 1; pageNo <= listPages; pageNo++) {
			if (store.callsSince(SOURCE, OffsetDateTime.now().minusHours(24)) >= dailyLimit) {
				return new Result(calls, rows, seen.size(), "24시간 호출 상한 " + dailyLimit + "회에 닿았다");
			}
			Map<String, String> params = new LinkedHashMap<>();
			params.put("numOfRows", String.valueOf(TourApiResponse.MAX_ROWS));
			params.put("pageNo", String.valueOf(pageNo));
			calls++;
			Page page;
			try {
				page = call(params);
			}
			catch (SourceException e) {
				// 남은 쪽은 다음 실행에서 다시 받는다. 이미 저장된 값은 그대로다.
				log.warn("박물관 표준데이터 {}쪽 실패: {}", pageNo, e.code());
				return new Result(calls, rows, seen.size(), "원천 오류 " + e.code());
			}
			OffsetDateTime now = OffsetDateTime.now();
			Set<String> onPage = new LinkedHashSet<>();
			for (JsonNode row : page.items()) {
				String sourceId = MuseumMapper.key(row);
				LocalDate reference = MuseumMapper.reference(row);
				store.saveRecord(SOURCE, OPERATION, sourceId, row.toString(), reference == null ? null : reference.atStartOfDay(), now);
				onPage.add(sourceId);
				rows++;
			}
			for (String sourceId : onPage) {
				store.saveItem(SOURCE, MuseumMapper.toItem(sourceId, rows(sourceId)), now);
			}
			seen.addAll(onPage);
			// 마지막 쪽을 넘기면 03 NODATA(0건)로 온다.
			if (page.items().isEmpty() || pageNo * TourApiResponse.MAX_ROWS >= page.totalCount()) {
				break;
			}
		}
		return new Result(calls, rows, seen.size(), null);
	}

	/** 원천을 부르지 않고, 저장해 둔 원문으로 가공한 값을 다시 만든다. 가공 규칙을 고친 뒤에 쓴다. */
	public int reprocess() {
		List<String> ids = store.itemIds(SOURCE);
		for (String sourceId : ids) {
			store.saveItem(SOURCE, MuseumMapper.toItem(sourceId, rows(sourceId)), null);
		}
		return ids.size();
	}

	private List<JsonNode> rows(String sourceId) {
		return store.payloads(SOURCE, sourceId, OPERATION).stream().map(JSON::readTree).toList();
	}

	/** 1초 간격을 지켜 부르고, 결과가 무엇이든 호출 기록을 남긴다. */
	private Page call(Map<String, String> params) {
		long wait = 1000 - (System.currentTimeMillis() - lastRequestAt);
		if (wait > 0) {
			try {
				Thread.sleep(Duration.ofMillis(wait));
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new SourceException("INTERRUPTED");
			}
		}
		lastRequestAt = System.currentTimeMillis();
		OffsetDateTime at = OffsetDateTime.now();
		String shown = "numOfRows=" + params.get("numOfRows") + "&pageNo=" + params.get("pageNo");
		try {
			Page page = StandardResponse.parse(client.get(OPERATION, params));
			store.recordCall(SOURCE, OPERATION, shown, at, page.items().isEmpty() ? "EMPTY" : "OK", null, page.totalCount(), page.items().size());
			return page;
		}
		catch (SourceException e) {
			store.recordCall(SOURCE, OPERATION, shown, at, "ERROR", e.code(), null, null);
			throw e;
		}
	}

}
