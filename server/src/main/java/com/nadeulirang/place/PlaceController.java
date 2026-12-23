package com.nadeulirang.place;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.nadeulirang.collect.Kind;
import com.nadeulirang.collect.Regions;
import com.nadeulirang.place.PlaceQueries.Detail;
import com.nadeulirang.place.PlaceQueries.Page;
import com.nadeulirang.place.PlaceQueries.Search;
import com.nadeulirang.place.PlaceQueries.Sort;
import com.nadeulirang.place.PlaceQueries.Status;

/**
 * 화면이 부르는 조회 API(기획서 7장 5단계): 목록·검색, 상세, 지역 목록, 수집 상태.
 *
 * 흐름: 웹 서버(Next.js)가 부른다 → 조건을 확인한다 → {@link PlaceQueries}가 저장해 둔 값으로 답한다. 원천 API는 부르지 않는다.
 * 선택: 조건이 잘못되면 고쳐서 답하지 않고 400으로 알린다. 위치(near)는 받자마자 소수 셋째 자리(약 100m)로 뭉개고,
 *       정렬과 거리 계산에만 쓴다. DB에 저장하지 않고 로그에도 남기지 않는다(2026-12-20 결정).
 */
@RestController
public class PlaceController {

	private static final int MAX_LIMIT = 50;

	/** '내 주변'으로 볼 수 있는 가장 먼 거리(m). */

	private static final int MAX_WITHIN = 100_000;

	private final PlaceQueries queries;

	public PlaceController(PlaceQueries queries) {
		this.queries = queries;
	}

	/**
	 * 목록과 검색.
	 *
	 * @param from 이 날부터(yyyy-MM-dd). to가 없으면 이 하루다
	 * @param to 이 날까지. from과 함께 주면 그 기간과 하루라도 겹치는 것
	 * @param soon true면 '곧 시작'(기준일 다음 날부터 14일 뒤까지 시작하는 행사)
	 * @param region 지역 코드(/api/regions의 code)
	 * @param kinds 종류. 쉼표로 여러 개(FESTIVAL,EVENT,EXHIBITION,MUSEUM,CULTURAL_SITE)
	 * @param free true면 무료만
	 * @param q 이름에 들어 있는 글자
	 * @param sort ending(곧 끝나는 순, 기본)·starting(시작일 순)·near(가까운 순, near가 있어야 한다)·latest(축제 먼저, 최근에
	 *            시작한 순)·daily(사진 있는 곳 먼저, 날마다 다른 순서). 뒤의 둘은 홈이 쓴다
	 * @param near "위도,경도". 주면 카드마다 거리(distanceMeters)가 붙는다
	 * @param within 이 거리(m) 안에 있는 곳만('내 주변'). near가 있어야 하고, 좌표가 없는 곳은 빠진다
	 */
	@GetMapping("/api/places")
	public Page list(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
			@RequestParam(defaultValue = "false") boolean soon, @RequestParam(required = false) String region,
			@RequestParam(required = false) List<String> kinds, @RequestParam(defaultValue = "false") boolean free,
			@RequestParam(required = false) String q, @RequestParam(defaultValue = "ending") String sort,
			@RequestParam(required = false) String near, @RequestParam(required = false) Integer within,
			@RequestParam(defaultValue = "0") int offset,
			@RequestParam(defaultValue = "20") int limit) {
		if (from != null && to != null && from.isAfter(to)) {
			throw bad("from이 to보다 늦다");
		}
		if (region != null && Regions.name(region) == null) {
			throw bad("모르는 지역 코드");
		}
		if (offset < 0 || limit < 1 || limit > MAX_LIMIT) {
			throw bad("offset은 0 이상, limit는 1~" + MAX_LIMIT);
		}
		Set<Kind> kindSet = EnumSet.noneOf(Kind.class);
		for (String kind : kinds == null ? List.<String>of() : kinds) {
			try {
				kindSet.add(Kind.valueOf(kind));
			}
			catch (IllegalArgumentException e) {
				throw bad("모르는 종류");
			}
		}
		BigDecimal[] position = position(near);
		Sort order = switch (sort) {
			case "ending" -> Sort.ENDING;
			case "starting" -> Sort.STARTING;
			case "name" -> Sort.NAME;
			case "near" -> Sort.NEAR;
			case "latest" -> Sort.LATEST;
			case "daily" -> Sort.DAILY;
			default -> throw bad("모르는 정렬");
		};
		if (order == Sort.NEAR && position == null) {
			throw bad("가까운 순은 near가 있어야 한다");
		}
		if (within != null && (position == null || within < 100 || within > MAX_WITHIN)) {
			throw bad("within은 near와 함께, 100~" + MAX_WITHIN + "m");
		}
		String name = q == null || q.isBlank() ? null : q.trim();
		if (name != null && name.length() > 50) {
			throw bad("q는 50자까지");
		}
		return queries.list(new Search(from, to, soon, region, kindSet, free, name, order, position == null ? null : position[0],
				position == null ? null : position[1], within, offset, limit));
	}

	@GetMapping("/api/places/{id}")
	public Detail detail(@PathVariable long id) {
		return queries.detail(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

	/** 수집 상태(행사 정보가 늦어지고 있는지). 목록 위쪽의 '갱신 지연' 안내에 쓴다. */
	@GetMapping("/api/status")
	public Status status() {
		return queries.status();
	}

	/** 지역 고르기에 쓰는 시도 16개(보여 주는 순서대로). */
	@GetMapping("/api/regions")
	public List<Regions.Region> regions() {
		return Regions.ALL;
	}

	/** "위도,경도" → {위도, 경도}. 우리나라 범위 밖이거나 모양이 다르면 400이다. 소수 셋째 자리로 뭉갠다. */
	static BigDecimal[] position(String near) {
		if (near == null || near.isBlank()) {
			return null;
		}
		String[] parts = near.split(",");
		try {
			if (parts.length != 2) {
				throw new NumberFormatException();
			}
			BigDecimal latitude = new BigDecimal(parts[0].trim()).setScale(3, RoundingMode.HALF_UP);
			BigDecimal longitude = new BigDecimal(parts[1].trim()).setScale(3, RoundingMode.HALF_UP);
			if (latitude.doubleValue() < 33 || latitude.doubleValue() > 39 || longitude.doubleValue() < 124 || longitude.doubleValue() > 132) {
				throw new NumberFormatException();
			}
			return new BigDecimal[] { latitude, longitude };
		}
		catch (NumberFormatException e) {
			// 받은 값을 메시지에 싣지 않는다.
			throw bad("near는 \"위도,경도\"이고 우리나라 범위여야 한다");
		}
	}

	private static ResponseStatusException bad(String reason) {
		return new ResponseStatusException(HttpStatus.BAD_REQUEST, reason);
	}

}
