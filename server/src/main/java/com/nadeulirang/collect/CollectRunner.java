package com.nadeulirang.collect;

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
 * 수집을 한 번 돌리고 프로그램을 끝낸다. `--collect.run=tourapi`를 줬을 때만 만들어진다(scripts/collect.ps1이 그렇게 부른다).
 *
 * 선택: 방문자 요청과 수집을 섞지 않으려고, 웹 서버 안의 주소가 아니라 따로 실행하는 명령으로 두었다.
 * 정해진 시각에 자동으로 돌리는 것은 공개 서버 단계에서 정한다.
 */
@Component
@ConditionalOnProperty(name = "collect.run", havingValue = "tourapi")
public class CollectRunner implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(CollectRunner.class);

	private final TourApiCollector collector;
	private final ConfigurableApplicationContext context;
	private final int listPages;
	private final int detailItems;
	private final int dailyLimit;
	private final boolean force;
	private final boolean reprocess;
	private final String key;

	public CollectRunner(TourApiCollector collector, ConfigurableApplicationContext context,
			@Value("${collect.list-pages:1000}") int listPages, @Value("${collect.detail-items:0}") int detailItems,
			@Value("${collect.daily-limit:800}") int dailyLimit, @Value("${collect.force:false}") boolean force,
			@Value("${collect.reprocess:false}") boolean reprocess, @Value("${DATA_GO_KR_SERVICE_KEY:}") String key) {
		this.collector = collector;
		this.context = context;
		this.listPages = listPages;
		this.detailItems = detailItems;
		this.dailyLimit = dailyLimit;
		this.force = force;
		this.reprocess = reprocess;
		this.key = key;
	}

	@Override
	public void run(ApplicationArguments args) {
		int exitCode = 0;
		try {
			if (reprocess) {
				log.info("TourAPI 다시 가공 끝: {}건(원천 호출 없음)", collector.reprocess());
				System.exit(SpringApplication.exit(context, () -> 0));
			}
			TourApiCollector.Result result = collector.run(listPages, detailItems, dailyLimit, force);
			log.info("TourAPI 수집 끝: 호출 {}회, 목록 {}행, 상세 {}건{}", result.calls(), result.listRows(), result.detailItems(),
					result.stoppedBy() == null ? "" : ", 중간에 끝낸 이유: " + result.stoppedBy());
		}
		catch (RuntimeException e) {
			// 예상하지 못한 오류. 메시지에 키가 섞였을 수 있어 지우고 남긴다.
			log.error("TourAPI 수집 실패: {} {}", e.getClass().getSimpleName(), Secrets.scrub(e.getMessage(), key));
			exitCode = 1;
		}
		int code = exitCode;
		System.exit(SpringApplication.exit(context, () -> code));
	}

}
