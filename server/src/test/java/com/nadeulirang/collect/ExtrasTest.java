package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 상세 화면에만 쓰는 값(운영시간·휴무·주차·교통·홈페이지·소개·사진)을 원문에서 꺼내는 규칙. 사례는 docs/data.md '상세 값 꺼내기'다. */
class ExtrasTest {

	private static final ObjectMapper JSON = new ObjectMapper();

	private static JsonNode json(String text) {
		return JSON.readTree(text);
	}

	// ---- 글자 다듬기 ----

	@Test
	void 태그는_지우고_줄바꿈은_남긴다() {
		assertThat(Texts.plain("<p style=\"line-height: 1.8;\"><span>첫 문단이다.</span></p><p>둘째&nbsp;문단<br/>다음 줄</p>"))
				.isEqualTo("첫 문단이다.\n둘째 문단\n다음 줄");
	}

	@Test
	void 기호_표기를_글자로_되돌린다() {
		// 한눈에보는문화정보 전시 이름: 로마자의 악센트 글자도 기호 표기로 온다. 모르는 표기는 그대로 둔다.
		assertThat(Texts.unescape("STUDIO 50: CARR&Eacute; DE NATURE")).isEqualTo("STUDIO 50: CARRÉ DE NATURE");
		assertThat(Texts.unescape("caf&eacute; &uuml;ber &ccedil;a 25&deg; &xyz;")).isEqualTo("café über ça 25° &xyz;");
		assertThat(Texts.plain("경남도립미술관 &times; 비바프 &amp; 《환영들》 &#39;가&#39; &lt;나&gt;")).isEqualTo("경남도립미술관 × 비바프 & 《환영들》 '가' <나>");
		// 원천이 한 번 더 감싼 것(&amp;lt;)도 글자로 되돌린다.
		assertThat(Texts.plain("&amp;lt;젊은 예술가&amp;gt;")).isEqualTo("<젊은 예술가>");
	}

	@Test
	void 붙어_온_목록은_항목_표시_앞에서_줄을_바꾼다() {
		// 감귤박물관(TourAPI): 줄바꿈 없이 온다.
		assertThat(Texts.plain("- 09:00~18:00- 입장 마감 17:30")).isEqualTo("- 09:00~18:00\n- 입장 마감 17:30");
		assertThat(Texts.plain("[개인]- 일반 1,500원- 청소년 1,000원※ 도민 할인")).isEqualTo("[개인]\n- 일반 1,500원\n- 청소년 1,000원\n※ 도민 할인");
		// docs/data.md '요금 문장 나누기'의 사례: 제목과 대상별 금액, 시설별 금액으로 줄이 나뉜다.
		assertThat(Texts.plain("[개인]- 일반 1,500원- 청소년 1,000원[단체(10인 이상)]- 일반 1,000원"))
				.isEqualTo("[개인]\n- 일반 1,500원\n- 청소년 1,000원\n[단체(10인 이상)]\n- 일반 1,000원");
		assertThat(Texts.plain("돔하우스 5,000원(공사에 따른 휴관)- 큐빅하우스 3,000원")).isEqualTo("돔하우스 5,000원(공사에 따른 휴관)\n- 큐빅하우스 3,000원");
		// 고치거나 쪼개지 않는 사례는 그대로다.
		for (String kept : List.of("성인(조건 1000원", "입장료 1000원+체험 2000원", "1,000원-3,000원", "문의 055-123-4567", "무료(김치체험학교 유료)")) {
			assertThat(Texts.plain(kept)).isEqualTo(kept);
		}
		// 띄어 쓴 줄표와 시간·번호 사이의 줄표는 그대로 둔다.
		assertThat(Texts.plain("하절기 - 09:30~17:30, 문의 033-330-7900")).isEqualTo("하절기 - 09:30~17:30, 문의 033-330-7900");
	}

	@Test
	void 빈_값은_없는_것이다() {
		assertThat(Texts.plain(null)).isNull();
		assertThat(Texts.plain("  ")).isNull();
		assertThat(Texts.plain("<p>&nbsp;</p>")).isNull();
	}

	// ---- 홈페이지 주소 ----

	@Test
	void 홈페이지는_http_주소만_꺼낸다() {
		assertThat(Texts.url("https://sillok.gogung.go.kr/sillok/")).isEqualTo("https://sillok.gogung.go.kr/sillok/");
		// 링크 태그나 설명 문장이 섞여 있으면 주소만 꺼낸다(팔색찬란 4082595).
		assertThat(Texts.url("<a href=\"http://www.museum.go.kr\" target=\"_blank\">http://www.museum.go.kr</a>")).isEqualTo("http://www.museum.go.kr");
		assertThat(Texts.url("인스타그램 https://www.instagram.com/abc 참고")).isEqualTo("https://www.instagram.com/abc");
	}

	@Test
	void 스킴이_빠진_주소는_http를_붙인다() {
		// 예터박물관 www.yetermuseum.com, 갈골한과체험전시관 3539725
		assertThat(Texts.url("www.yetermuseum.com")).isEqualTo("http://www.yetermuseum.com");
		assertThat(Texts.url(" galgol.co.kr/exp ")).isEqualTo("http://galgol.co.kr/exp");
	}

	@Test
	void 주소_뒤에_붙어_온_말은_뗀다() {
		// 가회민화박물관(place 4) 등은 주소 바로 뒤에 다음 항목의 이름이 붙어 온다.
		assertThat(Texts.url("공식 홈페이지 http://www.gahoemuseum.org네이버 블로그 https://blog.naver.com/abc")).isEqualTo("http://www.gahoemuseum.org");
		assertThat(Texts.url("https://ngcm.ggcf.kr공식 인스타그램 https://www.instagram.com/abc")).isEqualTo("https://ngcm.ggcf.kr");
		// 표준데이터는 주소 둘을 +로 잇기도 한다.
		assertThat(Texts.url("http://www.gimc.or.kr+http://www.animationmuseum.com")).isEqualTo("http://www.gimc.or.kr");
		// 한글 도메인은 그대로 둔다.
		assertThat(Texts.url("http://성암미술관.한국")).isEqualTo("http://성암미술관.한국");
		assertThat(Texts.url("http://www.조각보박물관.kr/")).isEqualTo("http://www.조각보박물관.kr/");
		assertThat(Texts.url("http://www.ab박물관.kr")).isEqualTo("http://www.ab박물관.kr");
	}

	@Test
	void 주소가_아니면_홈페이지는_없다() {
		assertThat(Texts.url("홈페이지 참고")).isNull();
		assertThat(Texts.url("javascript:alert(1)")).isNull();
		assertThat(Texts.url("https://user:pass@example.com/info")).isNull();
		assertThat(Texts.url("")).isNull();
		assertThat(Texts.url(null)).isNull();
	}

	// ---- TourAPI ----

	@Test
	void TourAPI_박물관은_문화시설_필드에서_꺼낸다() {
		Extras extras = Extras.of("TOURAPI", Map.of(
				"detailCommon2", List.of(json("""
						[{"homepage": "https://sillok.gogung.go.kr/sillok/", "overview": "실록과 의궤를 전시한다.<br>어린이 박물관도 있다."}]""")),
				"detailIntro2", List.of(json("""
						[{"contenttypeid": "14", "usefee": "무료", "parkingfee": "2시간 무료", "parkingculture": "",
						  "usetimeculture": "- 하절기 09:30~17:30", "restdateculture": "매주 월요일"}]""")),
				"detailInfo2", List.of(json("""
						[{"infoname": "주차요금", "infotext": "2시간 무료"}]"""))));
		assertThat(extras.hours()).isEqualTo("- 하절기 09:30~17:30");
		assertThat(extras.closed()).isEqualTo("매주 월요일");
		assertThat(extras.parking()).isEqualTo("주차 요금: 2시간 무료");
		assertThat(extras.homepage()).isEqualTo("https://sillok.gogung.go.kr/sillok/");
		assertThat(extras.overview()).isEqualTo("실록과 의궤를 전시한다.\n어린이 박물관도 있다.");
		assertThat(extras.transit()).isNull();
	}

	@Test
	void TourAPI_문화관광지는_관광지_필드에서_꺼낸다() {
		Extras extras = Extras.of("TOURAPI", Map.of("detailIntro2", List.of(json("""
				[{"contenttypeid": "12", "parking": "가능", "usetime": "상시 개방", "restdate": "연중무휴"}]""")),
				"detailInfo2", List.of(json("""
						[{"infoname": "주차요금", "infotext": "소형 2,000원"}, {"infoname": "화장실", "infotext": "있음"}]"""))));
		assertThat(extras.hours()).isEqualTo("상시 개방");
		assertThat(extras.closed()).isEqualTo("연중무휴");
		assertThat(extras.parking()).isEqualTo("가능 · 주차 요금: 소형 2,000원");
	}

	@Test
	void TourAPI_행사는_행사_필드에서_꺼낸다() {
		Extras extras = Extras.of("TOURAPI", Map.of("detailCommon2", List.of(json("""
				[{"homepage": "", "overview": ""}]""")), "detailIntro2", List.of(json("""
				[{"contenttypeid": "15", "playtime": "10:00~21:00", "eventplace": "감악산 일원", "eventhomepage": "www.example.kr"}]""")),
				"detailInfo2", List.of(json("""
						[{"infoname": "행사소개", "infotext": "꽃밭과 밤하늘을 즐긴다."}]"""))));
		assertThat(extras.hours()).isEqualTo("10:00~21:00");
		assertThat(extras.venue()).isEqualTo("감악산 일원");
		assertThat(extras.homepage()).isEqualTo("http://www.example.kr");
		// 공통 소개가 비었으면 '행사소개' 행을 쓴다.
		assertThat(extras.overview()).isEqualTo("꽃밭과 밤하늘을 즐긴다.");
	}

	@Test
	void TourAPI_사진은_제1유형이고_주소_형식이_맞는_것만_쓴다() {
		Extras extras = Extras.of("TOURAPI", Map.of("detailImage2", List.of(json("""
				[{"cpyrhtDivCd": "Type1", "originimgurl": "http://tong.visitkorea.or.kr/cms/resource/67/3514667_image2_1.jpg"},
				 {"cpyrhtDivCd": "Type3", "originimgurl": "http://tong.visitkorea.or.kr/cms/resource/68/3514668_image2_1.jpg"},
				 {"cpyrhtDivCd": "", "originimgurl": "http://tong.visitkorea.or.kr/cms/resource/69/3514669_image2_1.jpg"},
				 {"cpyrhtDivCd": "Type1", "originimgurl": "https://example.com/a.jpg"},
				 {"cpyrhtDivCd": "Type1", "originimgurl": "http://tong.visitkorea.or.kr/cms/resource/67/3514667_image2_1.jpg"}]"""))));
		assertThat(extras.images()).containsExactly("https://tong.visitkorea.or.kr/cms/resource/67/3514667_image2_1.jpg");
	}

	@Test
	void 상세를_받지_않은_대상은_모두_없는_값이다() {
		Extras extras = Extras.of("TOURAPI", Map.of());
		assertThat(extras).isEqualTo(Extras.NONE);
		// 소개가 0건으로 온 대상(강경젓갈축제 506376)도 같다.
		assertThat(Extras.of("TOURAPI", Map.of("detailIntro2", List.of(json("[]"))))).isEqualTo(Extras.NONE);
	}

	// ---- 표준데이터 ----

	@Test
	void 소개에_엑셀_오류_글자만_있으면_소개가_없는_것으로_본다() {
		// 한국족보박물관 등 7곳: 원천 파일에서 수식 오류가 그대로 넘어왔다.
		Extras broken = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
				{"fcltyIntrcn": "NAME?"}"""))));
		assertThat(broken.overview()).isNull();
		Extras fine = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
				{"fcltyIntrcn": "족보 전문 공립박물관"}"""))));
		assertThat(fine.overview()).isEqualTo("족보 전문 공립박물관");
	}

	@Test
	void 박물관_표준데이터는_평일과_공휴일_시간을_함께_적는다() {
		Extras extras = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
				{"referenceDate": "2026-09-18", "rstdeInfo": "월(단, 공휴일인 월요일은 제외)+1월1일", "adultChrge": "2000", "yngbgsChrge": "1000",
				 "childChrge": "0", "etcChrgeInfo": "", "fcltyIntrcn": "우리나라 최초의 공립박물관이다.", "homepageUrl": "http://www.incheon.go.kr/museum",
				 "trnsportInfo": "마을버스(523번) 이용", "weekdayOperOpenHhmm": "09:00", "weekdayOperColseHhmm": "18:00",
				 "holidayOperOpenHhmm": "10:00", "holidayCloseOpenHhmm": "17:00"}"""))));
		// 평일과 공휴일 시각이 다르면 줄을 나눈다.
		assertThat(extras.hours()).isEqualTo("평일 09:00~18:00\n공휴일 10:00~17:00");
		// 휴무의 '+'는 쉼표로 바꾼다.
		assertThat(extras.closed()).isEqualTo("월(단, 공휴일인 월요일은 제외), 1월1일");
		assertThat(extras.feeNote()).isEqualTo("청소년 1,000원 · 어린이 무료");
		assertThat(extras.transit()).isEqualTo("마을버스(523번) 이용");
		assertThat(extras.homepage()).isEqualTo("http://www.incheon.go.kr/museum");
		assertThat(extras.overview()).isEqualTo("우리나라 최초의 공립박물관이다.");
	}

	@Test
	void 박물관_평일과_공휴일_시각이_같으면_한_줄로_합친다() {
		Extras extras = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
				{"weekdayOperOpenHhmm": "10:20", "weekdayOperColseHhmm": "19:00", "holidayOperOpenHhmm": "10:20", "holidayCloseOpenHhmm": "19:00"}"""))));
		assertThat(extras.hours()).isEqualTo("평일·공휴일 10:20~19:00");
	}

	@Test
	void 표준데이터의_더하기는_구분_기호로_바꾼다() {
		// (사)진주어린이박물관(박물관 표준데이터) 원문.
		Extras extras = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
				{"rstdeInfo": "일+1월 1일+설날연휴+추석연휴", "adultChrge": "7000", "yngbgsChrge": "15000", "childChrge": "15000",
				 "etcChrgeInfo": "30 할인(국가유공자+ 장애인+국민기초생활수급자+다자녀가구+ 만 65세 이상)+ 제휴기관 할인+무료(36개월미만 어린이 동반시 입장가능)+단체25명이상 10000원",
				 "trnsportInfo": "시내버스(121번+136번)"}"""))));
		// 휴무는 쉼표로. '일'을 '일요일'로 늘리지 않는다.
		assertThat(extras.closed()).isEqualTo("일, 1월 1일, 설날연휴, 추석연휴");
		// 기타 요금은 괄호 밖에서 줄을 바꾸고 괄호 안은 쉼표로. '30'을 30%로 바꾸지 않는다.
		assertThat(extras.feeNote()).isEqualTo("청소년 15,000원 · 어린이 15,000원\n30 할인(국가유공자, 장애인, 국민기초생활수급자, 다자녀가구, 만 65세 이상)\n"
				+ "제휴기관 할인\n무료(36개월미만 어린이 동반시 입장가능)\n단체25명이상 10000원");
		assertThat(extras.transit()).isEqualTo("시내버스(121번, 136번)");
	}

	@Test
	void 기타_요금이_뜻_없는_값이면_적지_않는다() {
		for (String etc : List.of("0", "-", "무료")) {
			Extras extras = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
					{"adultChrge": "0", "yngbgsChrge": "0", "childChrge": "0", "etcChrgeInfo": "%s"}""".formatted(etc)))));
			assertThat(extras.feeNote()).as("기타 %s", etc).isEqualTo("청소년 무료 · 어린이 무료");
		}
		// 어른이 유료인데 기타가 '무료'뿐이면 뜻이 있을 수 있어 그대로 둔다.
		Extras paid = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
				{"adultChrge": "3000", "yngbgsChrge": "0", "childChrge": "0", "etcChrgeInfo": "무료"}"""))));
		assertThat(paid.feeNote()).isEqualTo("청소년 무료 · 어린이 무료\n무료");
	}

	@Test
	void 십만_이상인_청소년_어린이_요금은_원천_값_그대로_적는다() {
		// 1004섬수석미술관(박물관 표준데이터) 원문.
		Extras extras = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
				{"adultChrge": "1000020", "yngbgsChrge": "500020", "childChrge": "300020", "etcChrgeInfo": ""}"""))));
		assertThat(extras.feeNote()).isEqualTo("청소년 500020(원천 값 그대로) · 어린이 300020(원천 값 그대로)");
	}

	@Test
	void 박물관_시간은_열고_닫는_시각이_둘_다_있을_때만_적는다() {
		Extras extras = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(json("""
				{"weekdayOperOpenHhmm": "09:00", "weekdayOperColseHhmm": "", "holidayOperOpenHhmm": "00:00", "holidayCloseOpenHhmm": "00:00",
				 "yngbgsChrge": "", "childChrge": "무료관람"}"""))));
		// 닫는 시각이 없으면 적지 않는다. 00:00~00:00은 '시간을 적지 않음'으로 보아 쓰지 않는다.
		assertThat(extras.hours()).isNull();
		// 숫자가 아닌 요금은 금액으로 읽지 않는다.
		assertThat(extras.feeNote()).isNull();
	}

	@Test
	void 표준데이터는_기준일이_최근인_행부터_채워진_값을_쓴다() {
		Extras extras = Extras.of("MUSEUM_STD", Map.of("tn_pubr_public_museum_artgr_info_api", List.of(
				json("""
						{"referenceDate": "2026-01-01", "rstdeInfo": "매주 월요일", "homepageUrl": "http://old.example.kr"}"""),
				json("""
						{"referenceDate": "2026-09-18", "rstdeInfo": "", "homepageUrl": "http://new.example.kr"}"""))));
		assertThat(extras.homepage()).isEqualTo("http://new.example.kr");
		assertThat(extras.closed()).isEqualTo("매주 월요일");
	}

	@Test
	void 축제_표준데이터는_장소와_홈페이지와_내용을_꺼낸다() {
		Extras extras = Extras.of("FESTIVAL_STD", Map.of("tn_pubr_public_cltur_fstvl_api", List.of(json("""
				{"opar": "수성못 일원", "fstvlCo": "문화·예술", "homepageUrl": "https://www.suseong.kr/", "referenceDate": "2026-07-30"}"""))));
		assertThat(extras.venue()).isEqualTo("수성못 일원");
		assertThat(extras.homepage()).isEqualTo("https://www.suseong.kr/");
		assertThat(extras.overview()).isEqualTo("문화·예술");
		assertThat(extras.hours()).isNull();
	}

	@Test
	void 축제_표준데이터의_더하기는_쉼표로_바꾼다() {
		Extras extras = Extras.of("FESTIVAL_STD", Map.of("tn_pubr_public_cltur_fstvl_api", List.of(json("""
				{"opar": "금남로+충장로+5.18민주광장", "fstvlCo": "공연프로그램+먹거리부스+체험프로그램+불꽃놀이 등"}"""))));
		assertThat(extras.venue()).isEqualTo("금남로, 충장로, 5.18민주광장");
		assertThat(extras.overview()).isEqualTo("공연프로그램, 먹거리부스, 체험프로그램, 불꽃놀이 등");
	}

	@Test
	void TourAPI의_더하기는_그대로_둔다() {
		assertThat(Texts.plain("입장료 1000원+체험 2000원")).isEqualTo("입장료 1000원+체험 2000원");
	}

	// ---- 한눈에보는문화정보 ----

	@Test
	void 문화정보는_장소와_주소와_소개를_꺼내고_사진은_쓰지_않는다() {
		Extras extras = Extras.of("CULTURE_INFO", Map.of(
				"realm2", List.of(json("""
						{"place": "루나아틀리에", "thumbnail": "http://www.culture.go.kr/upload/a.jpg"}""")),
				"detail2", List.of(json("""
						{"url": "", "placeUrl": "https://www.instagram.com/lunaatelier.gallery", "place": "루나아틀리에",
						 "imgUrl": "http://www.culture.go.kr/upload/a.jpg", "contents1": "<p><span>소장품은 미술관의 자산이다.</span></p>"}"""))));
		assertThat(extras.venue()).isEqualTo("루나아틀리에");
		// 전시 주소(url)가 비었으면 장소의 주소(placeUrl)를 쓴다.
		assertThat(extras.homepage()).isEqualTo("https://www.instagram.com/lunaatelier.gallery");
		assertThat(extras.overview()).isEqualTo("소장품은 미술관의 자산이다.");
		assertThat(extras.images()).isEmpty();
	}

}
