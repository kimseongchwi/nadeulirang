package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.nadeulirang.collect.Dates.Pair;
import com.nadeulirang.collect.Fees.Fee;

import tools.jackson.databind.JsonNode;

/**
 * 전시정보(통합)(문화공공데이터광장, 국립 박물관·미술관 등이 올린 전시)의 원문을 가공한 값({@link SourceItem})으로 바꾼다.
 *
 * 문제: 기관마다 칸을 다르게 쓴다. 기간이 PERIOD에도 EVENT_PERIOD에도 있고, 주소와 좌표는 아예 없다.
 *       국립중앙박물관이 지방 국립박물관의 전시를 한 번 더 싣고, 고칠 때마다 같은 전시가 새 행으로 온다.
 * 흐름: 행 → {@link #key}로 같은 전시끼리 모은다 → {@link #ordered}로 믿을 행부터 세운다 → {@link #toItem}이 값 하나로 만든다.
 * 선택: 박물관이 직접 올린 행이 있으면 다시 실은 행의 이름·기간은 보지 않는다. 주소는 여는 곳의 이름으로 {@link #VENUES}에서 찾고,
 *       모르는 곳이면 짐작하지 않고 비운다. 사진은 이용 조건을 확인하지 못해 쓰지 않는다.
 */
public final class KcisaMapper {

	public static final String SOURCE = "KCISA_EXHIBITION";
	public static final String OPERATION = "API_CCA_145";

	private record Venue(String address, String longitude, String latitude) {
	}

	/**
	 * 전시가 열리는 곳의 주소와 좌표. 손으로 찾은 것이 아니라 우리가 받은 값이다(2026-12-29): 박물관 표준데이터,
	 * 거기 없는 국립익산박물관은 TourAPI, 국립중앙도서관은 한눈에보는문화정보.
	 */
	private static final Map<String, Venue> VENUES = Map.ofEntries(
			venue("국립중앙박물관", "서울특별시 용산구 서빙고로 137", "126.9777402465", "37.5247022358"),
			venue("국립경주박물관", "경상북도 경주시 일정로 186", "129.2286819147", "35.8294300868"),
			venue("국립광주박물관", "광주광역시 북구 하서로 110", "126.8839514540", "35.1896565756"),
			venue("국립전주박물관", "전북특별자치도 전주시 완산구 쑥고개로 249", "127.0883735000", "35.8010386600"),
			venue("국립부여박물관", "충청남도 부여군 부여읍 금성로 5", "126.9178932509", "36.2756427697"),
			venue("국립공주박물관", "충청남도 공주시 관광단지길 34", "127.1121799490", "36.4655291230"),
			venue("국립진주박물관", "경상남도 진주시 남강로 626-35", "128.0768441000", "35.1890137100"),
			venue("국립청주박물관", "충청북도 청주시 상당구 명암로 143", "127.5120091000", "36.6496689400"),
			venue("국립대구박물관", "대구광역시 수성구 청호로 321", "128.6383420000", "35.8455760000"),
			venue("국립김해박물관", "경상남도 김해시 가야의길 190", "128.8725848349", "35.2435280000"),
			venue("국립제주박물관", "제주특별자치도 제주시 일주동로 17", "126.5479096000", "33.5137967100"),
			venue("국립춘천박물관", "강원특별자치도 춘천시 우석로 70", "127.7521906961", "37.8640187675"),
			venue("국립나주박물관", "전라남도 나주시 반남면 고분로 747", "126.6589014216", "34.9148538318"),
			venue("국립익산박물관", "전북특별자치도 익산시 금마면 미륵사지로 362", "127.0285926910", "36.0114496890"),
			venue("국립한글박물관", "서울특별시 용산구 서빙고로 139", "126.9777402465", "37.5247022358"),
			venue("국립세계문자박물관", "인천광역시 연수구 센트럴로 217", "126.6381068000", "37.3946390000"),
			venue("대한민국역사박물관", "서울특별시 종로구 세종대로 198", "126.9783394425", "37.5737136067"),
			venue("국립중앙도서관", "서울특별시 서초구 반포대로 201", "127.0029854712", "37.4976179405"),
			venue("국립아시아문화전당", "광주광역시 동구 문화전당로 38", "126.9202542000", "35.1467193000"),
			venue("예술의전당", "서울특별시 서초구 남부순환로 2406", "127.0142152000", "37.4802402000"),
			venue("한국영화박물관", "서울특별시 마포구 월드컵북로 400", "126.8898935260", "37.5804510731"),
			venue("국립현대미술관 서울", "서울특별시 종로구 삼청로 30", "126.9800879949", "37.5786280285"),
			venue("국립현대미술관 과천", "경기도 과천시 광명로 313", "127.0199298940", "37.4310370000"),
			venue("국립현대미술관 덕수궁", "서울특별시 중구 세종대로 99", "126.9739120000", "37.5661681521"),
			venue("국립현대미술관 청주", "충청북도 청주시 청원구 상당로 314", "127.4923823595", "36.6561956312"));

	/** 지방 국립박물관 홈페이지의 앞 이름(jinju.museum.go.kr)과 박물관. */
	private static final Map<String, String> BRANCHES = Map.ofEntries(Map.entry("gyeongju", "국립경주박물관"), Map.entry("gwangju", "국립광주박물관"),
			Map.entry("jeonju", "국립전주박물관"), Map.entry("buyeo", "국립부여박물관"), Map.entry("gongju", "국립공주박물관"),
			Map.entry("jinju", "국립진주박물관"), Map.entry("cheongju", "국립청주박물관"), Map.entry("daegu", "국립대구박물관"),
			Map.entry("gimhae", "국립김해박물관"), Map.entry("jeju", "국립제주박물관"), Map.entry("chuncheon", "국립춘천박물관"),
			Map.entry("naju", "국립나주박물관"), Map.entry("iksan", "국립익산박물관"));

	/** 전시를 스스로 열지 않고 다른 기관의 건물에서 여는 곳. 장소를 모르면 주소를 비운다. */
	private static final String HANGEUL = "국립한글박물관";

	private static final Pattern BRANCH = Pattern.compile("^https?://([a-z]+)\\.museum\\.go\\.kr/");
	/** 지방 국립박물관 홈페이지에서 전시 번호를 담는 이름들. */
	private static final Pattern NUMBER = Pattern
			.compile("[?&](?:mngNo|exbiNo|d_mng_no|mng_no|dspyNo|spclExhtId|speclExhibitMngSn|seq)=([0-9A-Za-z_]+)");
	private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}|(?<!\\d)20\\d{6}(?!\\d)");
	private static final Pattern PERIOD = Pattern.compile("(" + DATE.pattern() + ")[^~]*~\\s*(" + DATE.pattern() + ")");
	private static final Pattern ABROAD = Pattern.compile("^(중국|일본|대만|홍콩|미국|영국|프랑스|독일|이탈리아|스페인|호주|캐나다|러시아|베트남|태국|싱가포르)\\s");
	private static final Pattern HANGUL = Pattern.compile("[가-힣]");
	private static final Pattern ESCAPED_TAG = Pattern.compile("(?i)</?(p|br|div|span|strong|b|em|li|ul|font|a|img|h[1-6]|table|tr|td)\\b[^>]*>");

	private static final Pattern STYLE = Pattern.compile("(?is)(?:<|&lt;)(style|script)\\b.*?(?:<|&lt;)/\\1\\s*(?:>|&gt;)");

	private KcisaMapper() {
	}

	private static Map.Entry<String, Venue> venue(String name, String address, String longitude, String latitude) {
		return Map.entry(name, new Venue(address, longitude, latitude));
	}

	/** 같은 전시의 열쇠: 여는 기관과 그 기관의 전시 번호. 다시 실은 행은 주소(URL)로 실제 기관과 번호를 알아낸다. */
	public static String key(JsonNode row) {
		String branch = branch(row);
		Matcher number = NUMBER.matcher(text(row, "URL") == null ? "" : text(row, "URL"));
		if (branch != null && number.find()) {
			return branch + "|" + number.group(1);
		}
		return text(row, "CNTC_INSTT_NM") + "|" + text(row, "LOCAL_ID");
	}

	private static String branch(JsonNode row) {
		String url = text(row, "URL");
		Matcher host = BRANCH.matcher(url == null ? "" : url);
		return host.find() ? BRANCHES.get(host.group(1)) : null;
	}

	/** 기관이 직접 올린 행을 앞에, 그 안에서는 최근에 모은 행을 앞에 둔다. 직접 올린 행이 하나라도 있으면 다시 실은 행은 뺀다. */
	static List<JsonNode> ordered(List<JsonNode> rows) {
		List<JsonNode> direct = rows.stream().filter(row -> branch(row) == null || branch(row).equals(text(row, "CNTC_INSTT_NM"))).toList();
		List<JsonNode> sorted = new ArrayList<>((direct.isEmpty() ? rows : direct).reversed());
		sorted.sort(Comparator.comparing((JsonNode row) -> text(row, "COLLECTED_DATE"), Comparator.nullsFirst(Comparator.naturalOrder())).reversed());
		return sorted;
	}

	/**
	 * @param sourceId {@link #key}
	 * @param rows 그 전시의 원문 전부(받은 순서)
	 */
	public static SourceItem toItem(String sourceId, List<JsonNode> rows) {
		List<JsonNode> all = ordered(rows);
		String institution = sourceId.substring(0, sourceId.indexOf('|'));
		String title = title(StandardRows.first(all, "TITLE"));
		String site = line(StandardRows.first(all, "EVENT_SITE"));
		Venue venue = venue(institution, site);
		Optional<Pair> period = period(all);
		String charge = plain(StandardRows.first(all, "CHARGE"));
		String fee = charge == null || charge.equals("-") ? null : charge;
		Fee parsed = Fees.parse(fee);
		String tel = plain(StandardRows.first(all, "CONTACT_POINT"));
		return new SourceItem(sourceId, null, null, null, null, visitable(title, site) ? Kind.EXHIBITION : null, title,
				venue == null ? null : venue.address(), null, venue == null ? null : Regions.of(null, venue.address()), null,
				venue == null ? null : new BigDecimal(venue.longitude()), venue == null ? null : new BigDecimal(venue.latitude()),
				tel == null ? null : tel.split("\n")[0].trim(), null, period.map(Pair::start).orElse(null), period.map(Pair::end).orElse(null), false, fee,
				parsed.amount(), parsed.status(), false, null);
	}

	/**
	 * 우리나라에서 가볼 수 있는, 이름이 정해진 전시인가. 아니면 종류를 비워 검토 대기로 둔다.
	 * 빼는 것: 다른 나라에서 여는 전시, 이름에 '(가제)'가 붙은 준비 중인 전시, 이름과 장소가 모두 영어뿐인 행(같은 전시를 영어로 한 번 더 올린 것).
	 */
	private static boolean visitable(String title, String site) {
		if (title == null || title.contains("(가제)") || (site != null && ABROAD.matcher(site).find())) {
			return false;
		}
		return site == null || HANGUL.matcher(title).find() || HANGUL.matcher(site).find();
	}

	static SourceItem withoutKind(SourceItem i) {
		return new SourceItem(i.sourceId(), i.contentTypeId(), i.lcls1(), i.lcls2(), i.lcls3(), null, i.title(), i.addr1(), i.addr2(), i.sidoCode(),
				i.sigunguCode(), i.longitude(), i.latitude(), i.tel(), i.imageUrl(), i.startDate(), i.endDate(), i.scheduleConflict(), i.feeText(),
				i.feeAmount(), i.feeStatus(), i.feeConflict(), i.sourceModified());
	}

	/** 새로 담을 만한가: 전시이고, 기간을 알고, 아직 끝나지 않았다. 이미 담은 것은 이 조건과 상관없이 값을 고친다. */
	static boolean worthSaving(SourceItem item, LocalDate today) {
		return item.kind() != null && item.endDate() != null && !item.endDate().isBefore(today);
	}

	/** 이름·기간·장소가 모두 같으면 같은 글자다. 기관이 같은 전시를 번호만 바꿔 여러 번 올린 것을 하나만 담는 데 쓴다. */
	static String sameShow(SourceItem item) {
		return String.join("|", item.title().replaceAll("[^0-9A-Za-z가-힣\\p{IsHan}]", ""), String.valueOf(item.startDate()), String.valueOf(item.endDate()),
				String.valueOf(item.addr1()));
	}

	/** 날짜가 적힌 가장 앞의 행에서만 읽는다. 그 행의 끝나는 날이 비었으면 예전 행의 날짜로 메우지 않는다. */
	private static Optional<Pair> period(List<JsonNode> rows) {
		for (JsonNode row : rows) {
			for (String field : List.of("PERIOD", "EVENT_PERIOD")) {
				String value = text(row, field);
				if (value != null && DATE.matcher(value).find()) {
					Matcher found = PERIOD.matcher(value);
					return found.find() ? Dates.pair(found.group(1), found.group(2)) : Optional.empty();
				}
			}
		}
		return Optional.empty();
	}

	/** 장소 글에 아는 곳의 이름이 있으면 그곳, 없으면 기관 자신이다. */
	private static Venue venue(String institution, String site) {
		String place = site == null ? "" : site.replaceAll("\\s+", "");
		if (institution.equals("국립현대미술관")) {
			for (String branch : List.of("서울", "과천", "덕수궁", "청주")) {
				if (place.startsWith(branch)) {
					return VENUES.get(institution + " " + branch);
				}
			}
			// 어린이미술관은 과천관 안에 있다(문화정보의 '오~감각미술관' 주소로 확인, 2026-12-29).
			return place.equals("어린이미술관") ? VENUES.get(institution + " 과천") : null;
		}
		for (Map.Entry<String, Venue> known : VENUES.entrySet()) {
			// '의정부예술의전당'처럼 이름 가운데에 들어 있는 것은 다른 곳이다.
			if (place.startsWith(known.getKey())) {
				return known.getValue();
			}
		}
		return switch (institution) {
			case HANGEUL -> null;
			case "국립박물관문화재단" -> VENUES.get("국립중앙박물관");
			case "한국영상자료원" -> VENUES.get("한국영화박물관");
			default -> VENUES.get(institution);
		};
	}

	/** 상세에 보여 줄 값({@link Extras}). */
	static Extras extras(List<JsonNode> rows) {
		if (rows.isEmpty()) {
			return Extras.NONE;
		}
		List<JsonNode> all = ordered(rows);
		String key = key(all.getFirst());
		String institution = key.substring(0, key.indexOf('|'));
		String site = line(StandardRows.first(all, "EVENT_SITE"));
		// 장소에 '기획전시실'이나 '덕수궁'만 적은 기관이 많아 기관 이름을 앞에 붙인다. 다른 건물에서 여는 한글박물관은 붙이지 않는다.
		String venue = site == null ? (institution.equals(HANGEUL) ? null : institution)
				: site.contains(institution) || institution.equals(HANGEUL) ? site : institution + " " + site;
		String hours = StandardRows.first(all, "EVENT_PERIOD");
		return new Extras(venue, hours == null || DATE.matcher(hours).find() ? null : plain(hours), null, null, null, null,
				Texts.url(StandardRows.first(all, "URL")), plain(StandardRows.first(all, "DESCRIPTION")), List.of());
	}

	/** 홈페이지에서 딸려 온 꾸미기 코드(style·script)는 내용까지 뺀다. 태그가 한 번 더 감싸여 온 글(&amp;lt;p&amp;gt;)은 한 번 더 다듬는다. '&lt;이어진 보람&gt;' 같은 꺾쇠 이름은 태그가 아니라서 남는다. */
	private static String plain(String text) {
		String once = text == null ? null : Texts.plain(STYLE.matcher(text).replaceAll(""));
		return once != null && ESCAPED_TAG.matcher(once).find() ? Texts.plain(once) : once;
	}

	private static String title(String text) {
		return text == null ? null : CultureMapper.unescape(text.replaceAll("(?i)<br\\s*/?>", " "));
	}

	private static String line(String text) {
		String value = plain(text);
		return value == null ? null : value.replaceAll("\\s+", " ");
	}

	private static String text(JsonNode node, String field) {
		return TourApiResponse.text(node, field);
	}

}
