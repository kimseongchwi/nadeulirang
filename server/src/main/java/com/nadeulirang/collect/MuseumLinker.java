package com.nadeulirang.collect;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.nadeulirang.collect.Links.Conflict;
import com.nadeulirang.collect.Links.Decision;
import com.nadeulirang.collect.Links.Grade;

/**
 * TourAPI 박물관과 박물관 표준데이터의 같은 곳을 잇는다. 원천은 부르지 않고 DB와 검토 파일만 본다.
 *
 * 흐름: {@link #candidates}가 후보를 파일로 내놓는다 → 사람이 검토 파일(links/museum.tsv)에 같음/다름을 적는다
 *       → {@link #apply}가 '같음'인 표준 대상을 TourAPI 대상의 place로 옮긴다.
 * 선택: 검토 결과를 DB가 아니라 저장소의 파일에 둔다. DB를 새로 만들어도(공개 서버 등) 검토를 다시 하지 않아도 된다.
 *       apply는 여러 번 돌려도 결과가 같다. 파일에서 '같음'을 지우거나 '다름'으로 바꾸고 다시 돌리면 묶음이 풀린다.
 */
@Component
public class MuseumLinker {

	private static final String TOUR = TourApiMapper.SOURCE;
	private static final String STANDARD = MuseumMapper.SOURCE;

	private final CollectStore store;
	private final Path reviewFile;
	private final Path candidatesFile;

	public MuseumLinker(CollectStore store, @Value("${collect.links-file:src/main/resources/links/museum.tsv}") String reviewFile,
			@Value("${collect.candidates-file:../.local/links/museum-candidates.tsv}") String candidatesFile) {
		this.store = store;
		this.reviewFile = Path.of(reviewFile);
		this.candidatesFile = Path.of(candidatesFile);
	}

	/** 등급별 후보 수와 내놓은 파일. */
	public record Candidates(Map<Grade, Integer> counts, int alreadyDecided, Path file) {
	}

	/** 적용 결과. feeConflicts·addressConflicts는 두 원천이 묶인 place 가운데 값이 서로 다른 곳의 수다. */
	public record Applied(int linked, int unlinked, int missing, int linkedPlaces, int feeConflicts, int addressConflicts) {
	}

	private record Candidate(Grade grade, Integer meters, SourceItem tour, SourceItem standard) {
	}

	/** 아직 검토하지 않은 후보를 파일로 내놓는다. 앞 네 칸은 검토 파일과 같아서 줄을 그대로 옮겨 적을 수 있다. */
	public Candidates candidates() {
		Set<String> decided = new HashSet<>();
		for (Decision decision : readReview()) {
			decided.add(decision.tourApiId() + "\t" + decision.standardId());
		}
		List<SourceItem> standards = store.museums(STANDARD);
		List<Candidate> found = new ArrayList<>();
		int alreadyDecided = 0;
		for (SourceItem tour : store.museums(TOUR)) {
			for (SourceItem standard : standards) {
				Optional<Grade> grade = Links.grade(tour, standard);
				if (grade.isEmpty()) {
					continue;
				}
				if (decided.contains(tour.sourceId() + "\t" + standard.sourceId())) {
					alreadyDecided++;
					continue;
				}
				found.add(new Candidate(grade.get(), Links.meters(tour, standard), tour, standard));
			}
		}
		found.sort(Comparator.comparing(Candidate::grade).thenComparing(c -> c.tour().title()));

		Map<Grade, Integer> counts = new HashMap<>();
		List<String> lines = new ArrayList<>();
		lines.add("결정\tTourAPI contentid\t표준 source_id\t검토일\t등급\t거리(m)\tTourAPI 이름\t표준 이름\tTourAPI 주소\t표준 주소");
		for (Candidate c : found) {
			counts.merge(c.grade(), 1, Integer::sum);
			lines.add(String.join("\t", "", c.tour().sourceId(), c.standard().sourceId(), "", c.grade().name(),
					c.meters() == null ? "" : c.meters().toString(), cell(c.tour().title()), cell(c.standard().title()),
					cell(c.tour().addr1()), cell(c.standard().addr1())));
		}
		try {
			Files.createDirectories(candidatesFile.toAbsolutePath().getParent());
			Files.write(candidatesFile, lines, StandardCharsets.UTF_8);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return new Candidates(counts, alreadyDecided, candidatesFile.toAbsolutePath().normalize());
	}

	/**
	 * 검토 파일대로 묶는다. 표준 대상마다 있어야 할 place를 정하고, 지금과 다르면 옮긴다.
	 * '같음'이면 TourAPI 대상의 place, 아니면 혼자 쓰는 place다(다른 원천과 묶여 있었다면 새 place를 만들어 푼다).
	 */
	@Transactional
	public Applied apply() {
		Map<String, String> sameAs = new HashMap<>();
		for (Decision decision : readReview()) {
			if (!decision.same()) {
				continue;
			}
			String before = sameAs.put(decision.standardId(), decision.tourApiId());
			if (before != null && !before.equals(decision.tourApiId())) {
				// 한 시설이 TourAPI의 두 곳과 같을 수는 없다. 고르지 않고 멈춘다.
				throw new IllegalStateException("검토 파일에서 표준 대상 하나가 TourAPI 두 곳과 '같음'이다: " + decision.standardId());
			}
		}
		int linked = 0;
		int unlinked = 0;
		int missing = 0;
		Set<Long> linkedPlaces = new HashSet<>();
		for (SourceItem standard : store.museums(STANDARD)) {
			long current = store.placeId(STANDARD, standard.sourceId()).orElseThrow();
			String tourId = sameAs.remove(standard.sourceId());
			Optional<Long> target = tourId == null ? Optional.empty() : store.placeId(TOUR, tourId);
			if (tourId != null && target.isEmpty()) {
				missing++;
			}
			if (target.isPresent()) {
				if (current != target.get()) {
					store.setPlace(STANDARD, standard.sourceId(), target.get());
					linked++;
				}
				linkedPlaces.add(target.get());
			}
			else if (store.members(current).stream().anyMatch(m -> !m.source().equals(STANDARD))) {
				store.setPlace(STANDARD, standard.sourceId(), store.newPlace());
				unlinked++;
			}
		}
		// 검토 파일에는 있는데 DB에 없는 표준 대상(원천에서 이름이나 주소가 바뀐 경우). 추측해 다른 대상에 붙이지 않는다.
		missing += sameAs.size();
		store.deleteEmptyPlaces();

		int feeConflicts = 0;
		int addressConflicts = 0;
		for (long placeId : linkedPlaces) {
			Conflict conflict = Links.conflict(store.members(placeId));
			feeConflicts += conflict.fee() ? 1 : 0;
			addressConflicts += conflict.address() ? 1 : 0;
		}
		return new Applied(linked, unlinked, missing, linkedPlaces.size(), feeConflicts, addressConflicts);
	}

	private List<Decision> readReview() {
		try {
			return Files.exists(reviewFile) ? Links.parseReview(Files.readAllLines(reviewFile, StandardCharsets.UTF_8)) : List.of();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** 탭과 줄바꿈이 칸을 깨지 않게 한다. */
	private static String cell(String text) {
		return text == null ? "" : text.replaceAll("[\\t\\r\\n]+", " ");
	}

}
