package com.nadeulirang.collect;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 지역(시도) 맞추기(docs/data.md '지역 맞추기').
 *
 * 문제: TourAPI는 시도를 코드로 주고, 나머지 세 원천은 주소 글자만 준다. 표기도 섞여 있다
 *       ('전라남도'·'광주광역시'·'전남광주통합특별시', '전북'·'전라북도'·'전북특별자치도', '세종특별시').
 * 흐름: (TourAPI 시도 코드, 주소) → 우리 지역 코드. 코드가 아는 값이면 그대로, 아니면 주소 첫 단어를 이름표와 견준다.
 * 선택: 지역은 TourAPI의 시도 16개를 기준으로 한다(전남과 광주는 통합특별시 하나). 맞출 수 없으면 고르지 않고 미확인(null)이다.
 *       줄임 이름은 첫 단어가 정확히 같을 때만 받는다. '광주'는 광주광역시인지 경기도 광주시인지 알 수 없어 받지 않는다.
 */
public final class Regions {

	/** 화면에 보여 주는 순서와 이름. */
	public record Region(String code, String name) {
	}

	public static final List<Region> ALL = List.of(new Region("11", "서울"), new Region("26", "부산"), new Region("27", "대구"),
			new Region("28", "인천"), new Region("30", "대전"), new Region("31", "울산"), new Region("36110", "세종"),
			new Region("41", "경기"), new Region("51", "강원"), new Region("43", "충북"), new Region("44", "충남"),
			new Region("52", "전북"), new Region("12", "전남광주"), new Region("47", "경북"), new Region("48", "경남"),
			new Region("50", "제주"));

	/** 주소가 이 글자로 시작하면 그 지역이다(붙여 쓴 주소 '강원특별자치도양구군'도 맞는다). */
	private static final Map<String, String> PREFIXES = new LinkedHashMap<>();
	/** 첫 단어가 정확히 이 글자일 때만 그 지역이다. */
	private static final Map<String, String> SHORT_NAMES = new LinkedHashMap<>();

	static {
		prefix("11", "서울특별시");
		prefix("26", "부산광역시");
		prefix("27", "대구광역시");
		prefix("28", "인천광역시");
		prefix("30", "대전광역시");
		prefix("31", "울산광역시");
		prefix("36110", "세종특별자치시", "세종특별시");
		prefix("41", "경기도");
		prefix("51", "강원특별자치도", "강원도");
		prefix("43", "충청북도");
		prefix("44", "충청남도");
		prefix("52", "전북특별자치도", "전라북도");
		prefix("12", "전남광주통합특별시", "전라남도", "광주광역시");
		prefix("47", "경상북도");
		prefix("48", "경상남도");
		prefix("50", "제주특별자치도", "제주도");
		for (Region region : ALL) {
			SHORT_NAMES.put(region.name(), region.code());
		}
		SHORT_NAMES.put("서울시", "11");
		SHORT_NAMES.put("전남", "12");
	}

	private Regions() {
	}

	private static void prefix(String code, String... names) {
		for (String name : names) {
			PREFIXES.put(name, code);
		}
	}

	public static String of(String sidoCode, String address) {
		if (name(sidoCode) != null) {
			return sidoCode;
		}
		if (address == null || address.isBlank()) {
			return null;
		}
		String first = address.trim().split("\\s+")[0];
		for (Map.Entry<String, String> prefix : PREFIXES.entrySet()) {
			if (first.startsWith(prefix.getKey())) {
				return prefix.getValue();
			}
		}
		return SHORT_NAMES.get(first);
	}

	/** 지역 코드의 이름. 모르는 코드면 null이다. */
	public static String name(String code) {
		return ALL.stream().filter(region -> region.code().equals(code)).map(Region::name).findFirst().orElse(null);
	}

}
