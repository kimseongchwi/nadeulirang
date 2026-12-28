package com.nadeulirang.collect;

import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.BiFunction;
import java.util.function.BiPredicate;
import java.util.function.Function;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.nadeulirang.collect.TourApiResponse.Page;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 표준데이터 두 원천(박물관·축제) 수집 한 번의 흐름. 두 원천은 주소와 응답 모양이 같고 행을 읽는 법만 다르다.
 *
 * 흐름: 전국 목록을 20행씩 쪽마다 받는다 → 행마다 원문을 저장한다 → 그 쪽에 나온 대상마다, 저장된 원문 전부로 값을 다시 가공한다.
 *       이 원천들은 목록이 곧 전부라서 상세 호출이 없다.
 * 선택: 같은 대상의 행이 다른 쪽에 흩어져 있어도 되도록, 받은 행 하나가 아니라 그 대상의 원문 전부를 보고 가공한다.
 *       예산·간격·오류 처리는 TourAPI와 같다(docs/data.md '오류 코드와 호출 예산'). 상한만 다르다(원천마다 24시간 8,000회).
 */
@Component
public class StandardCollector {

	private static final Logger log = LoggerFactory.getLogger(StandardCollector.class);
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final ObjectMapper JSON = new ObjectMapper();

	/**
	 * 원천 하나를 읽는 법.
	 *
	 * @param key 행 → 대상의 열쇠(source_id)
	 * @param toItem (열쇠, 그 대상의 원문 전부) → 가공한 값
	 * @param skip (행, 오늘) → 새로 담지 않을 행인가
	 */
	public record Dataset(String label, String source, String operation, Function<JsonNode, String> key,
			BiFunction<String, List<JsonNode>, SourceItem> toItem, BiPredicate<JsonNode, LocalDate> skip) {

		public static final Dataset MUSEUM = new Dataset("박물관 표준데이터", MuseumMapper.SOURCE, MuseumMapper.OPERATION,
				MuseumMapper::key, MuseumMapper::toItem, (row, today) -> false);
		// 이미 끝난 회차는 새로 담지 않는다(TourAPI 행사와 같은 선택). 이미 저장된 것은 지우지 않는다.
		public static final Dataset FESTIVAL = new Dataset("축제 표준데이터", FestivalMapper.SOURCE, FestivalMapper.OPERATION,
				FestivalMapper::key, FestivalMapper::toItem, FestivalMapper::ended);
	}

	private final StandardClient client;
	private final CollectStore store;
	private final StopSignal stop;

	private long lastRequestAt;

	public StandardCollector(StandardClient client, CollectStore store, StopSignal stop) {
		this.stop = stop;
		this.client = client;
		this.store = store;
	}

	/** 실행 결과 요약. rows는 담은 행, skipped는 건너뛴 행, stoppedBy는 중간에 끝낸 이유(없으면 null)다. */
	public record Result(int calls, int rows, int skipped, int items, String stoppedBy) {
	}

	/**
	 * @param listPages 받을 쪽 수(끝까지 받으려면 큰 수)
	 * @param dailyLimit 24시간 동안 부를 수 있는 횟수
	 * @param force 지난 실행이 인증 오류로 끝났어도 다시 부른다(사람이 키와 기간을 확인한 뒤에 쓴다)
	 */
	public Result run(Dataset dataset, int listPages, int dailyLimit, boolean force) {
		String source = dataset.source();
		int calls = 0;
		int rows = 0;
		int skipped = 0;
		Set<String> seen = new LinkedHashSet<>();
		Optional<String> last = store.lastResultCode(source);
		if (!force && last.isPresent() && new SourceException(last.get()).stopsSource()) {
			return new Result(0, 0, 0, 0, "지난 실행이 오류 " + last.get() + "로 끝났다. 키와 활용 기간을 확인한 뒤 force로 다시 실행한다");
		}
		LocalDate today = LocalDate.now(SEOUL);
		for (int pageNo = 1; pageNo <= listPages; pageNo++) {
			if (stop.requested()) {
				return new Result(calls, rows, skipped, seen.size(), StopSignal.REASON);
			}
			if (store.callsSince(source, OffsetDateTime.now().minusHours(24)) >= dailyLimit) {
				return new Result(calls, rows, skipped, seen.size(), "24시간 호출 상한 " + dailyLimit + "회에 닿았다");
			}
			Map<String, String> params = new LinkedHashMap<>();
			params.put("numOfRows", String.valueOf(TourApiResponse.MAX_ROWS));
			params.put("pageNo", String.valueOf(pageNo));
			calls++;
			Page page;
			try {
				page = call(dataset, params);
			}
			catch (SourceException e) {
				// 남은 쪽은 다음 실행에서 다시 받는다. 이미 저장된 값은 그대로다.
				log.warn("{} {}쪽 실패: {}", dataset.label(), pageNo, e.code());
				return new Result(calls, rows, skipped, seen.size(), "원천 오류 " + e.code());
			}
			OffsetDateTime now = OffsetDateTime.now();
			Set<String> onPage = new LinkedHashSet<>();
			for (JsonNode row : page.items()) {
				if (dataset.skip().test(row, today)) {
					skipped++;
					continue;
				}
				String sourceId = dataset.key().apply(row);
				LocalDate reference = StandardRows.reference(row);
				store.saveRecord(source, dataset.operation(), sourceId, row.toString(), reference == null ? null : reference.atStartOfDay(), now);
				onPage.add(sourceId);
				rows++;
			}
			for (String sourceId : onPage) {
				store.saveItem(source, dataset.toItem().apply(sourceId, rows(dataset, sourceId)), now);
			}
			seen.addAll(onPage);
			// 마지막 쪽을 넘기면 03 NODATA(0건)로 온다.
			if (page.items().isEmpty() || pageNo * TourApiResponse.MAX_ROWS >= page.totalCount()) {
				break;
			}
		}
		return new Result(calls, rows, skipped, seen.size(), null);
	}

	/** 원천을 부르지 않고, 저장해 둔 원문으로 가공한 값을 다시 만든다. 가공 규칙을 고친 뒤에 쓴다. */
	public int reprocess(Dataset dataset) {
		List<String> ids = store.itemIds(dataset.source());
		for (String sourceId : ids) {
			store.saveItem(dataset.source(), dataset.toItem().apply(sourceId, rows(dataset, sourceId)), null);
		}
		return ids.size();
	}

	private List<JsonNode> rows(Dataset dataset, String sourceId) {
		return store.payloads(dataset.source(), sourceId, dataset.operation()).stream().map(JSON::readTree).toList();
	}

	/** 1초 간격을 지켜 부르고, 결과가 무엇이든 호출 기록을 남긴다. */
	private Page call(Dataset dataset, Map<String, String> params) {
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
			Page page = StandardResponse.parse(client.get(dataset.operation(), params));
			store.recordCall(dataset.source(), dataset.operation(), shown, at, page.items().isEmpty() ? "EMPTY" : "OK", null,
					page.totalCount(), page.items().size());
			return page;
		}
		catch (SourceException e) {
			store.recordCall(dataset.source(), dataset.operation(), shown, at, "ERROR", e.code(), null, null);
			throw e;
		}
	}

}
