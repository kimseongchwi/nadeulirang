package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.nadeulirang.collect.Fees.Fee;
import com.nadeulirang.collect.Fees.FeeClaim;

/**
 * 서로 다른 원천의 대상이 같은 곳인지 가리는 규칙(docs/data.md '원천끼리 잇기').
 *
 * 문제: 같은 박물관이 TourAPI와 표준데이터에 따로 있고, 두 원천에 공통 ID가 없다. 이름만 같은 다른 곳도 있다.
 * 흐름: {@link #grade}로 후보를 뽑는다 → 사람이 검토 파일에 같음/다름을 적는다 → {@link #parseReview}로 읽어 '같음'만 묶는다
 *       → 묶인 뒤에도 원천별 값은 따로 남고, 다르면 {@link #conflict}가 충돌이라고 알려 준다.
 * 선택: 여기서는 아무것도 자동으로 묶지 않는다. 등급은 검토 순서를 정할 뿐이다.
 */
public final class Links {

	/** 이 거리 안이면 '가깝다'. 큰 시설은 원천마다 좌표를 찍은 자리가 수백 미터씩 다르다(2026-12-20 실측). */
	public static final int NEAR_METERS = 500;

	private static final double EARTH_RADIUS = 6_371_000;

	private Links() {
	}

	/** 후보 등급. 위에 있을수록 같은 곳일 가능성이 높다. */
	public enum Grade {
		/** 이름과 주소가 같고 500m 이내 */
		SAME_NAME_ADDRESS,
		/** 이름이 같고 500m 이내(주소는 다르게 적힘) */
		SAME_NAME_NEAR,
		/** 한쪽 이름이 다른 쪽에 들어 있고 500m 이내 */
		PART_NAME_NEAR,
		/** 이름이 같지만 500m를 넘거나 좌표가 없음 */
		SAME_NAME_FAR,
		/** 주소만 같고 이름은 다름(한 주소에 여러 시설이 있는 곳이 많다) */
		SAME_ADDRESS
	}

	/** 검토 파일의 한 줄. same이 false면 '다름'이라고 확인한 것이다. */
	public record Decision(boolean same, String tourApiId, String standardId) {
	}

	/** 한 place에 묶인 원천별 값 하나. */
	public record Member(String source, SourceItem item) {
	}

	/** 묶인 원천끼리 요금·주소·일정이 다른가. */
	public record Conflict(boolean fee, boolean address, boolean schedule) {
	}

	public static Optional<Grade> grade(SourceItem a, SourceItem b) {
		String nameA = Identity.normalize(a.title());
		String nameB = Identity.normalize(b.title());
		// 둘 다 기간이 있는데 하루도 겹치지 않으면 다른 회차다(같은 축제의 작년과 올해).
		boolean otherRound = a.startDate() != null && a.endDate() != null && b.startDate() != null && b.endDate() != null
				&& (a.endDate().isBefore(b.startDate()) || b.endDate().isBefore(a.startDate()));
		if (otherRound || nameA.isEmpty() || nameB.isEmpty()) {
			return Optional.empty();
		}
		String addressA = Identity.normalize(a.addr1());
		boolean sameAddress = !addressA.isEmpty() && addressA.equals(Identity.normalize(b.addr1()));
		Integer meters = meters(a, b);
		boolean near = meters != null && meters <= NEAR_METERS;
		if (nameA.equals(nameB)) {
			return Optional.of(!near ? Grade.SAME_NAME_FAR : sameAddress ? Grade.SAME_NAME_ADDRESS : Grade.SAME_NAME_NEAR);
		}
		String shorter = nameA.length() <= nameB.length() ? nameA : nameB;
		String longer = shorter == nameA ? nameB : nameA;
		if (near && shorter.length() >= 4 && longer.contains(shorter)) {
			return Optional.of(Grade.PART_NAME_NEAR);
		}
		return sameAddress ? Optional.of(Grade.SAME_ADDRESS) : Optional.empty();
	}

	/** 두 좌표 사이의 거리(미터, 하버사인 공식). 어느 한쪽에 좌표가 없으면 null. */
	public static Integer meters(SourceItem a, SourceItem b) {
		if (a.longitude() == null || a.latitude() == null || b.longitude() == null || b.latitude() == null) {
			return null;
		}
		double lat1 = radians(a.latitude());
		double lat2 = radians(b.latitude());
		double dLat = lat2 - lat1;
		double dLon = radians(b.longitude()) - radians(a.longitude());
		double h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(lat1) * Math.cos(lat2) * Math.pow(Math.sin(dLon / 2), 2);
		return (int) Math.round(2 * EARTH_RADIUS * Math.asin(Math.sqrt(h)));
	}

	/**
	 * 검토 파일을 읽는다. 탭으로 나눈 칸의 앞 세 칸(결정, TourAPI contentid, 표준 source_id)만 쓴다.
	 * 결정이 '같음'·'다름'이 아닌 줄(설명, 제목, 빈 줄, 아직 정하지 않은 줄)은 건너뛴다.
	 */
	public static List<Decision> parseReview(List<String> lines) {
		List<Decision> decisions = new ArrayList<>();
		for (String line : lines) {
			String[] cells = line.split("\t", -1);
			if (cells.length < 3) {
				continue;
			}
			String decision = cells[0].replace("\uFEFF", "").trim();
			if (decision.equals("같음") || decision.equals("다름")) {
				decisions.add(new Decision(decision.equals("같음"), cells[1].trim(), cells[2].trim()));
			}
		}
		return decisions;
	}

	/**
	 * 요금: 원천마다 말한 값(원문)을 {@link Fees#resolve}에 넣어 본다. 서로 다른 값이 있으면 충돌이다. 값을 주지 않은 원천은 세지 않는다.
	 * 주소: 괄호와 공백을 지우고도 다른 주소가 둘 이상이면 충돌이다(관리자의 확인 필요에 올라온다).
	 */
	public static Conflict conflict(List<Member> members) {
		boolean fee = fee(members).conflict() || members.stream().anyMatch(m -> m.item().feeConflict());
		// 서로 같은 주소로 볼 수 없는 것이 하나라도 있으면 충돌이다.
		List<SourceItem> located = members.stream().map(Member::item).filter(i -> i.addr1() != null && !i.addr1().isBlank()).toList();
		boolean address = located.stream().anyMatch(i -> !samePlace(i, located.get(0)));
		// 일정: 날짜를 준 원천끼리 시작일·종료일이 다르면 충돌이다(docs/data.md 날짜: 서로 다른 쌍이 둘 이상이면 미확인).
		long schedules = members.stream().map(Member::item).filter(i -> i.startDate() != null && i.endDate() != null)
				.map(i -> i.startDate() + "~" + i.endDate()).distinct().count();
		return new Conflict(fee, address, schedules > 1 || members.stream().anyMatch(m -> m.item().scheduleConflict()));
	}

	/**
	 * 같은 주소인가(2026-12-23 결정). 괄호·공백을 지우고 견주되, 두 가지는 다르다고 하지 않는다.
	 * ① 시도 이름의 표기: 원천마다 옛 이름과 새 이름을 섞어 쓴다(전라남도·광주광역시와 전남광주통합특별시, 전라북도와 전북특별자치도).
	 *    첫 단어를 지역 코드로 바꿔 견준다(Regions).
	 * ② 주소 뒤에 붙은 장소 이름: "…곤재로 27 함평엑스포공원 및 읍 시가지 일원". 한쪽이 다른 쪽으로 시작하고 이어지는 글자가
	 *    숫자나 '-'가 아닐 때만이다("대동로 1"과 "대동로 11", "대동로 1-2"는 다르다).
	 */
	public static boolean sameAddress(String a, String b) {
		String x = addressKey(a);
		String y = addressKey(b);
		String shorter = x.length() <= y.length() ? x : y;
		String longer = x.length() <= y.length() ? y : x;
		if (!longer.startsWith(shorter)) {
			return false;
		}
		return longer.length() == shorter.length() || !"0123456789-".contains(longer.substring(shorter.length(), shorter.length() + 1));
	}

	/** 도로명과 건물 번호: "신포로23번길 89", "안틀모시길11". 앞의 시·군·구·읍·면은 보지 않는다. */
	private static final Pattern ROAD = Pattern.compile("([가-힣]+[가-힣0-9·]*(?:로|길)(?:\\s*[0-9]+번?[가-힣]*길)?)\\s*([0-9]+(?:-[0-9]+)?)(?![0-9가-힣-])");

	/**
	 * 같은 주소이거나, 같은 시도에서 도로명과 건물 번호가 같고 500m 안인가(2026-12-29 결정).
	 * 가운데 이름만 다른 것을 다르다고 하지 않는다: 구가 바뀐 곳(인천 중구 → 제물포구·영종구), 읍·면을 빼고 적은 곳(당진시 송악읍).
	 * 같은 도로명은 다른 시·군·구에도 있어서 좌표가 없거나 멀면 다른 주소로 둔다.
	 * 축제·행사는 거리나 공원 일대에서 열려 원천마다 그 안의 다른 번지를 적는다(광복로 72-1과 광복중앙로 2). 500m 안이면 같은 행사장으로 본다.
	 */
	public static boolean samePlace(SourceItem a, SourceItem b) {
		if (sameAddress(a.addr1(), b.addr1())) {
			return true;
		}
		Integer meters = meters(a, b);
		if (outdoor(a) && outdoor(b) && meters != null && meters <= NEAR_METERS) {
			return true;
		}
		String region = Regions.of(null, a.addr1());
		String road = road(a.addr1());
		return region != null && region.equals(Regions.of(null, b.addr1())) && road != null && road.equals(road(b.addr1())) && meters != null
				&& meters <= NEAR_METERS;
	}

	private static boolean outdoor(SourceItem i) {
		return i.kind() == Kind.FESTIVAL || i.kind() == Kind.EVENT;
	}

	private static String road(String address) {
		Matcher found = ROAD.matcher(address.replaceAll("\\([^)]*\\)", " "));
		return found.find() ? found.group(1).replaceAll("\\s+", "") + " " + found.group(2) : null;
	}

	private static String addressKey(String address) {
		String[] words = address.trim().split("\\s+", 2);
		String code = Regions.of(null, words[0]);
		return Identity.normalize(code == null ? address : code + " " + (words.length > 1 ? words[1] : ""));
	}

	/** 묶인 원천들의 요금 원문을 함께 견준 결과. 카드 값(PlaceSummary)도 이것을 쓴다. */
	public static Fee fee(List<Member> members) {
		List<FeeClaim> claims = members.stream().map(m -> new FeeClaim(m.source(),
				m.item().sourceModified() == null ? null : m.item().sourceModified().toLocalDate(), m.item().feeText())).toList();
		return Fees.resolve(Fee.UNKNOWN, claims);
	}

	private static double radians(BigDecimal degrees) {
		return Math.toRadians(degrees.doubleValue());
	}

}
