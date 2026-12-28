package com.nadeulirang.admin;

import java.util.List;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.nadeulirang.admin.AdminQueries.Collect;
import com.nadeulirang.admin.AdminQueries.Dashboard;
import com.nadeulirang.admin.AdminQueries.PlaceDetail;
import com.nadeulirang.admin.AdminQueries.Places;
import com.nadeulirang.admin.AdminQueries.RunDetail;
import com.nadeulirang.admin.AdminQueries.Search;
import com.nadeulirang.collect.Regions;
import com.nadeulirang.collect.Regions.Region;

/** 관리자 화면의 대시보드·공고·수집 조회. 들어올 수 있는지는 {@link AdminGuard}가 앞에서 정한다. 바꾸는 것은 {@link AdminPlaceActions}가 한다. */
@RestController
class AdminDataController {

	private static final Set<String> CHANGES = Set.of("NEW", "CHANGED", "DETAIL");

	record Ids(List<Long> ids) {
	}

	record Visibility(List<Long> ids, boolean hidden) {
	}

	record StartCollect(List<String> sources, Boolean details) {
	}

	/** 바뀐 공고 수. 조건에 맞지 않아 건너뛴 것은 세지 않는다. */
	record Changed(int count) {
	}

	private final AdminQueries queries;
	private final AdminPlaceActions actions;
	private final AdminCollect collect;

	AdminDataController(AdminQueries queries, AdminPlaceActions actions, AdminCollect collect) {
		this.queries = queries;
		this.actions = actions;
		this.collect = collect;
	}

	@GetMapping("/api/admin/dashboard")
	Dashboard dashboard() {
		return queries.dashboard();
	}

	/** @param view all·visible·ended·hidden·conflict·unclassified. @param sort recent·name·ending·ended(최근에 끝난 순) */
	@GetMapping("/api/admin/places")
	Places places(@RequestParam(defaultValue = "all") String view, @RequestParam(required = false) String q,
			@RequestParam(required = false) String kind, @RequestParam(required = false) String region,
			@RequestParam(required = false) String source, @RequestParam(defaultValue = "recent") String sort,
			@RequestParam(defaultValue = "1") int page) {
		return queries.places(new Search(view, blank(q), blank(kind), blank(region), blank(source), sort, page(page)));
	}

	@GetMapping("/api/admin/places/{id}")
	PlaceDetail place(@PathVariable long id) {
		return queries.place(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

	@PostMapping("/api/admin/places/visibility")
	Changed visibility(@RequestBody Visibility request) {
		return new Changed(request.hidden() ? actions.hide(ids(request.ids())) : actions.show(ids(request.ids())));
	}

	@PostMapping("/api/admin/places/delete")
	Changed delete(@RequestBody Ids request) {
		return new Changed(actions.delete(ids(request.ids())));
	}

	/** 원천을 실제로 부른다. 다 받지 못했으면 502, 수집이 돌고 있으면 409다(끝날 때까지 기다리게 하지 않는다). */
	@PostMapping("/api/admin/places/{id}/recollect")
	void recollect(@PathVariable long id) {
		if (collect.running()) {
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
		if (!actions.recollect(id)) {
			throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);
		}
	}

	@GetMapping("/api/admin/regions")
	List<Region> regions() {
		return Regions.ALL;
	}

	@GetMapping("/api/admin/collect")
	Collect collect() {
		return queries.collect();
	}

	/** 화면에서 시작한 수집이 어디까지 갔는지. 돌고 있지 않으면 시작했을 때 할 일의 짐작도 준다. */
	@GetMapping("/api/admin/collect/now")
	AdminCollect.Now collectNow() {
		return collect.now();
	}

	/** 바로 답하고 수집은 뒤에서 돈다. 다른 수집이 돌고 있으면 409, 남은 호출이 모자라면 429다. */
	@PostMapping("/api/admin/collect/start")
	void startCollect(@RequestBody StartCollect request) {
		if (request.sources() == null || request.sources().isEmpty() || !AdminQueries.LIMITS.keySet().containsAll(request.sources())) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		switch (collect.start(request.sources(), Boolean.TRUE.equals(request.details()))) {
			case BUSY -> throw new ResponseStatusException(HttpStatus.CONFLICT);
			case NOT_ENOUGH -> throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
			case OK -> {
			}
		}
	}

	@PostMapping("/api/admin/collect/stop")
	void stopCollect() {
		collect.stop();
	}

	@GetMapping("/api/admin/collect/{id}")
	RunDetail run(@PathVariable long id, @RequestParam(required = false) String change, @RequestParam(defaultValue = "1") int page) {
		return queries.run(id, change != null && CHANGES.contains(change) ? change : null, page(page))
				.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

	private static List<Long> ids(List<Long> ids) {
		if (ids == null || ids.isEmpty() || ids.size() > AdminQueries.PAGE_SIZE || ids.stream().anyMatch(java.util.Objects::isNull)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		return ids;
	}

	private static String blank(String value) {
		return value == null || value.isBlank() ? null : value.trim();
	}

	private static int page(int page) {
		return Math.clamp(page, 1, 100_000);
	}

}
