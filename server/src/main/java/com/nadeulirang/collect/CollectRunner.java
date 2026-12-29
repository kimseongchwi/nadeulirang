package com.nadeulirang.collect;

import java.time.Duration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;

/**
 * 수집을 한 번 돌리고 프로그램을 끝낸다. `--collect.run=`에 tourapi·museum·festival·culture·exhibition(수집)이나 link-candidates·link-apply(잇기)를 줬을 때만 만들어진다
 * (scripts/collect.ps1과 scripts/link.ps1이 그렇게 부른다).
 *
 * 선택: 방문자 요청과 수집을 섞지 않으려고, 웹 서버 안의 주소가 아니라 따로 실행하는 명령으로 두었다.
 * 관리자의 수집 시작(admin의 AdminCollect)은 같은 수집기를 웹 서버 안에서 돌린다. 둘이 겹치지 않게 CollectLock을 함께 쓴다.
 * 공개 서버에서는 예약(deploy/systemd/nadeulirang-collect.timer)이 날마다 이 명령을 부른다.
 */
@Component
@ConditionalOnProperty(name = "collect.run")
public class CollectRunner implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(CollectRunner.class);

	private final TourApiCollector tourApi;
	private final StandardCollector standard;
	private final CultureCollector culture;
	private final KcisaCollector kcisa;
	private final SourceLinker linker;
	private final CollectStore store;
	private final CollectLock lock;
	private final String linkTarget;
	private final ConfigurableApplicationContext context;
	private final String source;
	private final int listPages;
	private final int detailItems;
	private final int dailyLimit;
	private final boolean force;
	private final boolean reprocess;
	private final boolean hidden;
	private final String key;

	public CollectRunner(TourApiCollector tourApi, StandardCollector standard, CultureCollector culture, KcisaCollector kcisa, SourceLinker linker, CollectStore store, CollectLock lock,
			ConfigurableApplicationContext context,
			@Value("${collect.run}") String source, @Value("${collect.link-target:museum}") String linkTarget,
			@Value("${collect.list-pages:1000}") int listPages,
			@Value("${collect.detail-items:0}") int detailItems, @Value("${collect.daily-limit:800}") int dailyLimit,
			@Value("${collect.force:false}") boolean force, @Value("${collect.reprocess:false}") boolean reprocess,
			@Value("${collect.hidden:false}") boolean hidden,
			@Value("${DATA_GO_KR_SERVICE_KEY:}") String key) {
		this.tourApi = tourApi;
		this.standard = standard;
		this.culture = culture;
		this.kcisa = kcisa;
		this.linker = linker;
		this.store = store;
		this.lock = lock;
		this.linkTarget = linkTarget;
		this.context = context;
		this.source = source;
		this.listPages = listPages;
		this.detailItems = detailItems;
		this.dailyLimit = dailyLimit;
		this.force = force;
		this.reprocess = reprocess;
		this.hidden = hidden;
		this.key = key;
	}

	@Override
	public void run(ApplicationArguments args) {
		int exitCode = 0;
		// 관리자가 화면에서 시작한 수집이 돌고 있으면 끝나기를 기다린다.
		try (CollectLock.Held held = lock.acquire(Duration.ofMinutes(30)).orElse(null)) {
			if (held == null) {
				throw new IllegalStateException("다른 수집이 30분 넘게 돌고 있다");
			}
			switch (source) {
				case "tourapi" -> runTourApi();
				case "museum" -> runStandard(StandardCollector.Dataset.MUSEUM);
				case "festival" -> runStandard(StandardCollector.Dataset.FESTIVAL);
				case "culture" -> runCulture();
				case "exhibition" -> runKcisa();
				case "link-candidates" -> runCandidates();
				case "link-apply" -> runApply();
				case "places" -> {
					// 카드 값만 다시 만든다(아래에서 한다).
				}
				default -> {
					log.error("모르는 명령: {} (tourapi, museum, festival, culture, exhibition, link-candidates, link-apply, places)", source);
					exitCode = 1;
				}
			}
			if (exitCode == 0) {
				// 수집이든 잇기든 끝나면 목록 카드 값을 다시 만든다(원천 호출 없음). 조회 API는 이 값만 읽는다.
				log.info("카드 값 다시 만들기 끝: place {}곳", store.refreshPlaces());
			}
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			exitCode = 1;
		}
		catch (RuntimeException e) {
			// 예상하지 못한 오류. 메시지에 키가 섞였을 수 있어 지우고 남긴다.
			log.error("{} 실패: {} {}", source, e.getClass().getSimpleName(), Secrets.scrub(e.getMessage(), key));
			exitCode = 1;
		}
		int code = exitCode;
		System.exit(SpringApplication.exit(context, () -> code));
	}

	private void runTourApi() {
		if (reprocess) {
			log.info("TourAPI 다시 가공 끝: {}건(원천 호출 없음)", tourApi.reprocess());
			return;
		}
		if (hidden) {
			TourApiCollector.Result result = tourApi.syncHidden(listPages, dailyLimit);
			log.info("TourAPI 숨김 확인 끝: 호출 {}회, 비표출 {}행, 새로 숨긴 대상 {}건{}", result.calls(), result.listRows(), result.detailItems(),
					stopped(result.stoppedBy()));
			return;
		}
		TourApiCollector.Result result = tourApi.run(listPages, detailItems, dailyLimit, force);
		log.info("TourAPI 수집 끝: 호출 {}회, 목록 {}행, 상세 {}건{}", result.calls(), result.listRows(), result.detailItems(),
				stopped(result.stoppedBy()));
	}

	private void runStandard(StandardCollector.Dataset dataset) {
		if (reprocess) {
			log.info("{} 다시 가공 끝: {}건(원천 호출 없음)", dataset.label(), standard.reprocess(dataset));
			return;
		}
		StandardCollector.Result result = standard.run(dataset, listPages, dailyLimit, force);
		log.info("{} 수집 끝: 호출 {}회, 담은 행 {}, 건너뛴 행 {}, 대상 {}건{}", dataset.label(), result.calls(), result.rows(),
				result.skipped(), result.items(), stopped(result.stoppedBy()));
	}

	private void runCulture() {
		if (reprocess) {
			log.info("문화정보 다시 가공 끝: {}건(원천 호출 없음)", culture.reprocess());
			return;
		}
		CultureCollector.Result result = culture.run(listPages, detailItems, dailyLimit, force);
		log.info("문화정보 수집 끝: 호출 {}회, 목록 {}행, 상세 {}건{}", result.calls(), result.listRows(), result.detailItems(),
				stopped(result.stoppedBy()));
	}

	private void runKcisa() {
		if (reprocess) {
			log.info("전시정보 다시 가공 끝: {}건(원천 호출 없음)", kcisa.reprocess());
			return;
		}
		KcisaCollector.Result result = kcisa.run(listPages, dailyLimit);
		log.info("전시정보 수집 끝: 호출 {}회, 받은 행 {}, 전시 {}건, 문화정보와 새로 묶음 {}건{}", result.calls(), result.rows(), result.items(),
				result.linked(), stopped(result.stoppedBy()));
	}

	private void runCandidates() {
		SourceLinker.Candidates result = linker.candidates(pairing());
		for (Links.Grade grade : Links.Grade.values()) {
			log.info("잇기 후보 {}: {}쌍", grade, result.counts().getOrDefault(grade, 0));
		}
		log.info("이미 검토한 쌍 {}개는 뺐다. 후보 파일: {}", result.alreadyDecided(), result.file());
	}

	private void runApply() {
		SourceLinker.Applied result = linker.apply(pairing());
		log.info("잇기 적용 끝: 새로 묶음 {}곳, 풀어 줌 {}곳, DB에 없어 건너뜀 {}곳", result.linked(), result.unlinked(), result.missing());
		log.info("두 원천이 묶인 place {}곳 가운데 요금이 서로 다른 곳 {}, 주소가 서로 다른 곳 {}, 일정이 서로 다른 곳 {}", result.linkedPlaces(),
				result.feeConflicts(), result.addressConflicts(), result.scheduleConflicts());
	}

	private SourceLinker.Pairing pairing() {
		return switch (linkTarget) {
			case "museum" -> SourceLinker.Pairing.MUSEUM;
			case "festival" -> SourceLinker.Pairing.FESTIVAL;
			case "exhibition" -> SourceLinker.Pairing.EXHIBITION;
			default -> throw new IllegalArgumentException("모르는 잇기 대상: " + linkTarget + " (museum, festival, exhibition)");
		};
	}

	private static String stopped(String reason) {
		return reason == null ? "" : ", 중간에 끝낸 이유: " + reason;
	}

}
