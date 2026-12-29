package com.nadeulirang.collect;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.nadeulirang.collect.Links.Decision;
import com.nadeulirang.collect.TourApiResponse.Page;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 전시정보(통합) 수집 한 번의 흐름.
 *
 * 문제: 이 원천에는 기간 조건이 없고, 전체 9,712행의 대부분이 끝난 전시다. 새로 올라오거나 고친 행이 앞에 온다.
 *       다시 실은 행만 보고 담으면 '중국에서 여는 전시'처럼 박물관이 직접 올린 행에만 있는 사실을 놓친다.
 * 흐름: 앞의 {@link #PAGES}쪽을 모두 받는다 → 같은 전시끼리 모은다 → 끝나지 않은 전시만 원문과 값을 저장한다
 *       → 검토 파일(links/kcisa.tsv)에 '같음'으로 적힌 것은 문화정보의 같은 전시가 있는 place로 옮긴다.
 * 선택: 한 쪽이라도 못 받으면 저장하지 않고 다음에 다시 한다(이미 저장된 값은 그대로다). 받은 값에서 빠진 전시도 지우지 않는다.
 *       data.go.kr이 아니라 문화공공데이터광장이라 인증키가 따로 있다(CULTURE_GO_KR_SERVICE_KEY).
 */
@Component
public class KcisaCollector {

	/** 2026-12-29에 아직 끝나지 않은 전시의 마지막 행이 649번째였다. 여유를 두고 1,000행까지 본다. */
	public static final int PAGES = 20;
	private static final int ROWS = 50;

	private static final String ADDRESS = "https://api.kcisa.kr/openapi/" + KcisaMapper.OPERATION + "/request";
	private static final Logger log = LoggerFactory.getLogger(KcisaCollector.class);
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final ObjectMapper JSON = new ObjectMapper();

	private final String key;
	private final CollectStore store;
	private final StopSignal stop;

	public KcisaCollector(@Value("${CULTURE_GO_KR_SERVICE_KEY:}") String key, CollectStore store, StopSignal stop) {
		this.key = key.trim();
		this.store = store;
		this.stop = stop;
	}

	/** rows는 받은 행, items는 담거나 고친 전시, linked는 문화정보의 같은 전시와 새로 묶은 수, stoppedBy는 중간에 끝낸 이유(없으면 null)다. */
	public record Result(int calls, int rows, int items, int linked, String stoppedBy) {
	}

	public Result run(int listPages, int dailyLimit) {
		Map<String, List<JsonNode>> shows = new LinkedHashMap<>();
		int calls = 0;
		int rows = 0;
		for (int pageNo = 1; pageNo <= Math.min(listPages, PAGES); pageNo++) {
			if (stop.requested()) {
				return new Result(calls, rows, 0, 0, StopSignal.REASON);
			}
			if (store.callsSince(KcisaMapper.SOURCE, OffsetDateTime.now().minusHours(24)) >= dailyLimit) {
				return new Result(calls, rows, 0, 0, "24시간 호출 상한 " + dailyLimit + "회에 닿았다");
			}
			calls++;
			Page page;
			try {
				page = call(pageNo);
			}
			catch (SourceException e) {
				log.warn("전시정보 {}쪽 실패: {}", pageNo, e.code());
				return new Result(calls, rows, 0, 0, "원천 오류 " + e.code());
			}
			rows += page.items().size();
			// 원천은 최근 것부터 준다. 저장할 때 '받은 순서'가 오래된 것부터가 되도록 앞에 넣는다.
			page.items().forEach(row -> shows.computeIfAbsent(KcisaMapper.key(row), k -> new ArrayList<>()).addFirst(row));
			if (page.items().isEmpty() || pageNo * ROWS >= page.totalCount()) {
				break;
			}
		}
		int items = save(shows);
		return new Result(calls, rows, items, link(), null);
	}

	private int save(Map<String, List<JsonNode>> shows) {
		LocalDate today = LocalDate.now(SEOUL);
		OffsetDateTime now = OffsetDateTime.now();
		Set<String> known = new HashSet<>(store.itemIds(KcisaMapper.SOURCE));
		Set<String> excluded = excluded();

		List<SourceItem> found = new ArrayList<>();
		shows.forEach((id, rows) -> found.add(KcisaMapper.toItem(id, rows)));
		// 같은 전시를 여러 번 올렸으면 이미 담은 것을, 없으면 앞에 온(최근에 올린) 것을 담는다.
		found.sort(Comparator.comparing(item -> !known.contains(item.sourceId())));
		Set<String> saved = new HashSet<>();
		int count = 0;
		for (SourceItem item : found) {
			boolean fresh = KcisaMapper.worthSaving(item, today) && !excluded.contains(item.sourceId()) && !saved.contains(KcisaMapper.sameShow(item));
			if (!known.contains(item.sourceId()) && !fresh) {
				continue;
			}
			for (JsonNode row : shows.get(item.sourceId())) {
				store.saveRecord(KcisaMapper.SOURCE, KcisaMapper.OPERATION, item.sourceId(), row.toString(), null, now);
			}
			// 전에 받아 둔 원문까지 함께 보고 값을 만든다.
			store.saveItem(KcisaMapper.SOURCE, item(item.sourceId(), excluded), now);
			if (item.title() != null) {
				saved.add(KcisaMapper.sameShow(item));
			}
			count++;
		}
		return count;
	}

	/** 원천을 부르지 않고, 저장해 둔 원문으로 가공한 값을 다시 만든다. 가공 규칙이나 검토 파일을 고친 뒤에 쓴다. */
	public int reprocess() {
		List<String> ids = store.itemIds(KcisaMapper.SOURCE);
		Set<String> excluded = excluded();
		for (String id : ids) {
			store.saveItem(KcisaMapper.SOURCE, item(id, excluded), null);
		}
		link();
		return ids.size();
	}

	/** 저장해 둔 원문 전부로 만든 값. 이미 담은 뒤에 '다름'으로 적힌 전시는 종류를 비워 목록에서 뺀다. */
	private SourceItem item(String id, Set<String> excluded) {
		SourceItem item = KcisaMapper.toItem(id, store.payloads(KcisaMapper.SOURCE, id, KcisaMapper.OPERATION).stream().map(JSON::readTree).toList());
		return excluded.contains(id) ? KcisaMapper.withoutKind(item) : item;
	}

	private static Set<String> excluded() {
		return review().stream().filter(decision -> !decision.same()).map(Decision::standardId).collect(Collectors.toSet());
	}

	/** 문화정보의 같은 전시와 묶는다. 북마크도 함께 옮겨 간다(CollectStore.setPlace). 여러 번 돌려도 결과가 같다. */
	private int link() {
		int linked = 0;
		for (Decision decision : review()) {
			Optional<Long> mine = store.placeId(KcisaMapper.SOURCE, decision.standardId());
			Optional<Long> old = store.placeId(CultureMapper.SOURCE, decision.tourApiId());
			if (decision.same() && mine.isPresent() && old.isPresent() && !mine.get().equals(old.get())) {
				store.setPlace(KcisaMapper.SOURCE, decision.standardId(), old.get());
				linked++;
			}
		}
		if (linked > 0) {
			store.deleteEmptyPlaces();
		}
		return linked;
	}

	/** 검토 파일: 결정, 문화정보 seq, 전시정보의 열쇠. '같음'은 묶고 '다름'은 담지 않는다. 서버에서도 읽도록 jar 안에 있다. */
	static List<Decision> review() {
		try (InputStream in = KcisaCollector.class.getResourceAsStream("/links/kcisa.tsv")) {
			return Links.parseReview(new String(in.readAllBytes(), StandardCharsets.UTF_8).lines().toList());
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** 1초 간격을 지켜 부르고, 결과가 무엇이든 호출 기록을 남긴다. */
	private Page call(int pageNo) {
		Map<String, String> params = new LinkedHashMap<>();
		params.put("numOfRows", String.valueOf(ROWS));
		params.put("pageNo", String.valueOf(pageNo));
		String shown = "numOfRows=" + ROWS + "&pageNo=" + pageNo;
		if (pageNo > 1) {
			try {
				Thread.sleep(Duration.ofSeconds(1));
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new SourceException("INTERRUPTED");
			}
		}
		OffsetDateTime at = OffsetDateTime.now();
		try {
			Page page = TourApiResponse.parse(SourceHttp.get(ADDRESS, key, params, "application/json"), ROWS);
			store.recordCall(KcisaMapper.SOURCE, KcisaMapper.OPERATION, shown, at, page.items().isEmpty() ? "EMPTY" : "OK", null, page.totalCount(),
					page.items().size());
			return page;
		}
		catch (SourceException e) {
			store.recordCall(KcisaMapper.SOURCE, KcisaMapper.OPERATION, shown, at, "ERROR", e.code(), null, null);
			throw e;
		}
	}

}
