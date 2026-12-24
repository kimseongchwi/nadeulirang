package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Fees.FeeStatus;
import com.nadeulirang.collect.TourApiResponse.Page;

import tools.jackson.databind.JsonNode;

/**
 * 한눈에보는문화정보의 XML 응답을 읽고 가공하는 규칙. 응답은 2026-12-20에 실제로 받은 모양을 따랐다.
 * 규칙은 docs/data.md의 '응답 형식', '날짜', '요금 상태', '실패·빈 응답·상태'다.
 */
class CultureTest {

	private static final String LIST_ITEM = """
			<item><serviceName>전시</serviceName><seq>396296</seq>
			<title>하남역사박물관 이성산성 실감관 &amp;lt;이성산성, 한강을 지배하다&amp;gt;</title>
			<startDate>20210325</startDate><endDate>20261231</endDate><place>하남역사박물관</place><realmName>전시</realmName>
			<area>경기</area><sigungu>하남시</sigungu><thumbnail>http://www.culture.go.kr/upload/a.jpg</thumbnail>
			<gpsX>127.20608369133384</gpsX><gpsY>37.5454548377358</gpsY></item>""";

	private static final String DETAIL_ITEM = """
			<item><seq>396296</seq><title>하남역사박물관 이성산성 실감관</title><startDate>20210325</startDate><endDate>20261231</endDate>
			<place>하남역사박물관</place><realmName>전시</realmName><area>경기</area><sigungu>하남시</sigungu><price>무료</price>
			<contents1></contents1><url>https://example.go.kr/a?b=1&amp;c=2</url><phone>031-790-7990</phone>
			<imgUrl>http://www.culture.go.kr/upload/a.jpg</imgUrl><gpsX>127.20608369133384</gpsX><gpsY>37.5454548377358</gpsY>
			<placeAddr>경기도 하남시 덕풍동 617 하남역사박물관</placeAddr><placeSeq>1234</placeSeq></item>""";

	private static String list(int total, String items) {
		return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><response><header><resultCode>00</resultCode>"
				+ "<resultMsg>정상입니다.</resultMsg></header><body><totalCount>" + total + "</totalCount><PageNo>1</PageNo>"
				+ "<numOfrows>20</numOfrows><items>" + items + "</items></body></response>";
	}

	private static String detail(String items) {
		return "<response><header><resultCode>00</resultCode></header><body><items>" + items + "</items></body></response>";
	}

	private static JsonNode row(String item, String... replacements) {
		String text = item;
		for (int i = 0; i < replacements.length; i += 2) {
			assertThat(text).contains(replacements[i]);
			text = text.replace(replacements[i], replacements[i + 1]);
		}
		return CultureResponse.parse(detail(text)).items().get(0);
	}

	// ---- 응답 읽기 ----

	@Test
	void 목록_응답의_행을_필드_이름과_글자로_읽는다() {
		Page page = CultureResponse.parse(list(143, LIST_ITEM + LIST_ITEM.replace("396296", "246265")));
		assertThat(page.totalCount()).isEqualTo(143);
		assertThat(page.items()).hasSize(2);
		JsonNode row = page.items().get(0);
		assertThat(row.get("seq").stringValue()).isEqualTo("396296");
		assertThat(row.get("startDate").stringValue()).isEqualTo("20210325");
		assertThat(row.get("gpsX").stringValue()).isEqualTo("127.20608369133384");
	}

	@Test
	void 상세_응답에는_전체_건수가_없어서_행_수를_건수로_본다() {
		Page page = CultureResponse.parse(detail(DETAIL_ITEM));
		assertThat(page.totalCount()).isEqualTo(1);
		assertThat(page.items().get(0).get("price").stringValue()).isEqualTo("무료");
		assertThat(page.items().get(0).get("url").stringValue()).isEqualTo("https://example.go.kr/a?b=1&c=2");
	}

	@Test
	void 영건은_실패가_아니다() {
		assertThat(CultureResponse.parse(list(0, "")).items()).isEmpty();
		assertThat(CultureResponse.parse(detail("")).items()).isEmpty();
		assertThat(CultureResponse.parse("<response><header><resultCode>03</resultCode></header></response>").items()).isEmpty();
	}

	@Test
	void 오류_코드를_읽고_원문은_싣지_않는다() {
		assertThatThrownBy(() -> CultureResponse.parse(
				"<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>serviceKey=abc</errMsg><returnReasonCode>22</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>"))
				.isInstanceOfSatisfying(SourceException.class, e -> {
					assertThat(e.code()).isEqualTo("22");
					assertThat(e.getMessage()).doesNotContain("abc");
				});
		assertThatThrownBy(() -> CultureResponse.parse("<response><header><resultCode>30</resultCode></header></response>"))
				.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.code()).isEqualTo("30"));
	}

	@Test
	void 모양이_어긋난_응답은_실패다() {
		String[] bodies = { "", "글자", "{\"response\":{}}", "<response></response>", "<response><header><resultCode>00</resultCode></header></response>",
				list(5, ""), list(1, LIST_ITEM + LIST_ITEM), "<response><header><resultCode>00</resultCode></header><body><totalCount>많음</totalCount><items/></body></response>",
				// 외부 개체를 끌어오는 문서는 읽지 않는다.
				"<!DOCTYPE r [<!ENTITY x SYSTEM \"file:///c:/windows/win.ini\">]><response><header><resultCode>00</resultCode></header><body><items><item><seq>&x;</seq></item></items></body></response>" };
		for (String body : bodies) {
			assertThatThrownBy(() -> CultureResponse.parse(body)).as(body)
					.isInstanceOfSatisfying(SourceException.class, e -> assertThat(e.code()).isEqualTo("INVALID"));
		}
	}

	// ---- 가공 ----

	@Test
	void 목록_행만으로도_대상이_되고_상세가_없는_값은_비워_둔다() {
		SourceItem item = CultureMapper.toItem("396296", List.of(row(LIST_ITEM)), List.of());
		assertThat(item.sourceId()).isEqualTo("396296");
		assertThat(item.kind()).isEqualTo(Kind.EXHIBITION);
		// 원천이 꺾쇠를 두 번 감싸 보낸다. 글자로 되돌리되 HTML로 쓰지 않는다.
		assertThat(item.title()).isEqualTo("하남역사박물관 이성산성 실감관 <이성산성, 한강을 지배하다>");
		assertThat(item.startDate()).isEqualTo(LocalDate.of(2021, 3, 25));
		assertThat(item.endDate()).isEqualTo(LocalDate.of(2026, 12, 31));
		assertThat(item.longitude()).isEqualByComparingTo("127.2060836913");
		assertThat(item.latitude()).isEqualByComparingTo("37.5454548377");
		assertThat(item.addr1()).isNull();
		assertThat(item.tel()).isNull();
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(item.feeText()).isNull();
		// 사진 이용 조건을 확인하지 못해서 사진 주소는 쓰지 않는다.
		assertThat(item.imageUrl()).isNull();
	}

	@Test
	void 주소가_없어도_원천의_지역_이름으로_시도를_맞춘다() {
		// 상세에 주소(placeAddr)가 없는 전시가 있다. 목록의 area가 시도 이름이라 그것으로 지역을 맞춘다.
		assertThat(CultureMapper.toItem("1", List.of(row(LIST_ITEM)), List.of()).sidoCode()).isEqualTo(Regions.of(null, "경기도"));
		assertThat(CultureMapper.toItem("1", List.of(row(LIST_ITEM, "<area>경기</area>", "<area>서울시</area>")), List.of()).sidoCode())
				.isEqualTo(Regions.of(null, "서울"));
		// '광주'만으로는 광주광역시인지 알 수 없다는 규칙(Regions)을 그대로 따른다. 모르는 이름도 비워 둔다.
		assertThat(CultureMapper.toItem("1", List.of(row(LIST_ITEM, "<area>경기</area>", "<area>광주</area>")), List.of()).sidoCode()).isNull();
		assertThat(CultureMapper.toItem("1", List.of(row(LIST_ITEM, "<area>경기</area>", "<area></area>")), List.of()).sidoCode()).isNull();
	}

	@Test
	void 상세의_주소와_전화를_쓰고_요금_문장은_금액으로_바꾸지_않는다() {
		SourceItem item = CultureMapper.toItem("396296", List.of(row(LIST_ITEM)), List.of(row(DETAIL_ITEM)));
		assertThat(item.addr1()).isEqualTo("경기도 하남시 덕풍동 617 하남역사박물관");
		assertThat(item.tel()).isEqualTo("031-790-7990");
		// 글자가 정확히 '무료'면 무료다. 원문도 남긴다.
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.FREE);
		assertThat(item.feeAmount()).isEqualByComparingTo("0");
		assertThat(item.feeText()).isEqualTo("무료");
		// 다른 말이 붙은 문장은 금액으로 바꾸지 않고 미확인으로 둔다.
		SourceItem sentence = CultureMapper.toItem("396296", List.of(),
				List.of(row(DETAIL_ITEM, "<price>무료</price>", "<price>무료 / ※ 경복궁 관람료 별도</price>")));
		assertThat(sentence.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(sentence.feeAmount()).isNull();
		assertThat(sentence.feeText()).isEqualTo("무료 / ※ 경복궁 관람료 별도");
	}

	@Test
	void 요금이_숫자면_금액이고_0은_무료_빈_값은_미확인이다() {
		assertThat(CultureMapper.toItem("1", List.of(), List.of(row(DETAIL_ITEM, "<price>무료</price>", "<price>3000</price>"))).feeStatus())
				.isEqualTo(FeeStatus.PAID);
		assertThat(CultureMapper.toItem("1", List.of(), List.of(row(DETAIL_ITEM, "<price>무료</price>", "<price>0</price>"))).feeStatus())
				.isEqualTo(FeeStatus.FREE);
		SourceItem empty = CultureMapper.toItem("1", List.of(), List.of(row(DETAIL_ITEM, "<price>무료</price>", "<price></price>")));
		assertThat(empty.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(empty.feeText()).isNull();
	}

	@Test
	void 전시가_아닌_분야는_종류를_비워_검토_대기로_둔다() {
		SourceItem item = CultureMapper.toItem("204025", List.of(row(LIST_ITEM, "<realmName>전시</realmName>", "<realmName>연극</realmName>")), List.of());
		assertThat(item.kind()).isNull();
	}

	@Test
	void 값이_빠진_새_응답은_전에_받은_값을_지우지_않는다() {
		JsonNode before = row(DETAIL_ITEM, "<price>무료</price>", "<price>3000</price>");
		JsonNode after = row(DETAIL_ITEM, "<price>무료</price>", "<price></price>", "<phone>031-790-7990</phone>", "<phone></phone>",
				"<startDate>20210325</startDate>", "<startDate></startDate>");
		JsonNode listAfter = row(LIST_ITEM, "<startDate>20210325</startDate>", "<startDate>20269999</startDate>", "<gpsX>127.20608369133384</gpsX>", "<gpsX></gpsX>");
		SourceItem item = CultureMapper.toItem("396296", List.of(row(LIST_ITEM), listAfter), List.of(before, after));
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.PAID);
		assertThat(item.tel()).isEqualTo("031-790-7990");
		assertThat(item.startDate()).isEqualTo(LocalDate.of(2021, 3, 25));
		assertThat(item.longitude()).isNotNull();
	}

	@Test
	void 목록과_상세의_기간이_다르면_일정은_미확인이다() {
		SourceItem item = CultureMapper.toItem("396296", List.of(row(LIST_ITEM)),
				List.of(row(DETAIL_ITEM, "<endDate>20261231</endDate>", "<endDate>20270131</endDate>")));
		assertThat(item.startDate()).isNull();
		assertThat(item.scheduleConflict()).isTrue();
	}

	@Test
	void 가장_최근에_받은_값을_쓴다() {
		SourceItem item = CultureMapper.toItem("396296", List.of(row(LIST_ITEM), row(LIST_ITEM, "<endDate>20261231</endDate>", "<endDate>20270630</endDate>")), List.of());
		assertThat(item.endDate()).isEqualTo(LocalDate.of(2027, 6, 30));
	}

	@Test
	void 제목에_겹쳐_온_빈칸은_하나로_줄인다() {
		assertThat(CultureMapper.unescape("제2차 특별전  〈울산 문화유산〉 ")).isEqualTo("제2차 특별전 〈울산 문화유산〉");
	}

	@Test
	void 제목에_섞여_온_보이지_않는_글자는_뺀다() {
		// 원천이 붙여 넣은 글에 딸려 온 글자(U+FEFF, 폭 없는 빈칸)다. 화면에는 안 보이지만 검색과 이름 견주기를 어긋나게 한다.
		assertThat(CultureMapper.unescape("제7회 하이라이트 정기전시회 \uFEFFHIGHLIGHT")).isEqualTo("제7회 하이라이트 정기전시회 HIGHLIGHT");
		assertThat(CultureMapper.unescape("달\u200B항아리")).isEqualTo("달항아리");
	}

	@Test
	void 전시로_올라온_대관_모집_공고는_전시로_보지_않고_검토_대기로_둔다() {
		String title = "<title>하남역사박물관 이성산성 실감관 &amp;lt;이성산성, 한강을 지배하다&amp;gt;</title>";
		assertThat(CultureMapper.toItem("1", List.of(row(LIST_ITEM, title, "<title>[갤러리 원] 2026년 정기 대관모집</title>")), List.of()).kind()).isNull();
		assertThat(CultureMapper.toItem("1", List.of(row(LIST_ITEM, title, "<title>청주 갤러리 원 정기 대관 모집</title>")), List.of()).kind()).isNull();
		// 대관으로 열리는 전시는 전시다.
		assertThat(CultureMapper.toItem("1", List.of(row(LIST_ITEM, title, "<title>[대관] 나도 그려, 봄</title>")), List.of()).kind()).isEqualTo(Kind.EXHIBITION);
	}

}
