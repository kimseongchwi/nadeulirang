package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Fees.FeeStatus;
import com.nadeulirang.collect.PlaceSummary.Entry;

/**
 * 묶인 원천별 값을 목록 카드 한 장으로 줄이는 규칙과 지역 맞추기.
 * 사례는 2026-12-20 로컬 DB의 실제 값이다(docs/data.md '우리 대상 한 줄로 줄이기', '지역 맞추기').
 */
class PlaceSummaryTest {

	private static final LocalDate DEC_1 = LocalDate.of(2026, 12, 1);
	private static final LocalDate DEC_18 = LocalDate.of(2026, 12, 18);
	private static final LocalDate DEC_31 = LocalDate.of(2026, 12, 31);
	private static final LocalDate JAN_1 = LocalDate.of(2027, 1, 1);

	/** 값이 거의 없는 대상 하나. 필요한 값만 with…로 채운다. */
	private static SourceItem item(Kind kind, String title) {
		return new SourceItem("1", null, null, null, null, kind, title, null, null, null, null, null, null, null, null, null, null, false,
				null, null, FeeStatus.UNKNOWN, false, null);
	}

	private static SourceItem place(SourceItem i, String sidoCode, String addr1, String x, String y) {
		return new SourceItem(i.sourceId(), i.contentTypeId(), i.lcls1(), i.lcls2(), i.lcls3(), i.kind(), i.title(), addr1, i.addr2(),
				sidoCode, i.sigunguCode(), x == null ? null : new BigDecimal(x), y == null ? null : new BigDecimal(y), i.tel(), i.imageUrl(),
				i.startDate(), i.endDate(), i.scheduleConflict(), i.feeText(), i.feeAmount(), i.feeStatus(), i.feeConflict(),
				i.sourceModified());
	}

	private static SourceItem dates(SourceItem i, LocalDate start, LocalDate end) {
		return new SourceItem(i.sourceId(), i.contentTypeId(), i.lcls1(), i.lcls2(), i.lcls3(), i.kind(), i.title(), i.addr1(), i.addr2(),
				i.sidoCode(), i.sigunguCode(), i.longitude(), i.latitude(), i.tel(), i.imageUrl(), start, end, false, i.feeText(),
				i.feeAmount(), i.feeStatus(), i.feeConflict(), i.sourceModified());
	}

	private static SourceItem fee(SourceItem i, String text) {
		Fees.Fee fee = Fees.parse(text);
		return new SourceItem(i.sourceId(), i.contentTypeId(), i.lcls1(), i.lcls2(), i.lcls3(), i.kind(), i.title(), i.addr1(), i.addr2(),
				i.sidoCode(), i.sigunguCode(), i.longitude(), i.latitude(), i.tel(), i.imageUrl(), i.startDate(), i.endDate(),
				i.scheduleConflict(), text, fee.amount(), fee.status(), false, i.sourceModified());
	}

	private static SourceItem extra(SourceItem i, String tel, String imageUrl) {
		return new SourceItem(i.sourceId(), i.contentTypeId(), i.lcls1(), i.lcls2(), i.lcls3(), i.kind(), i.title(), i.addr1(), i.addr2(),
				i.sidoCode(), i.sigunguCode(), i.longitude(), i.latitude(), tel, imageUrl, i.startDate(), i.endDate(), i.scheduleConflict(),
				i.feeText(), i.feeAmount(), i.feeStatus(), i.feeConflict(), i.sourceModified());
	}

	private static Entry tour(SourceItem item) {
		return new Entry("TOURAPI", item, false);
	}

	private static Entry museum(SourceItem item) {
		return new Entry("MUSEUM_STD", item, false);
	}

	// ---- 한 줄로 줄이기 ----

	@Test
	void 원천이_하나면_그_값이_그대로_카드가_된다() {
		SourceItem item = fee(dates(place(item(Kind.EXHIBITION, "가장 긴, 시작"), null, "서울특별시 중구 을지로 281", "127.0090", "37.5665"),
				DEC_1, DEC_31), "무료");
		PlaceSummary card = PlaceSummary.of(List.of(new Entry("CULTURE_INFO", item, false)));
		assertThat(card.kind()).isEqualTo(Kind.EXHIBITION);
		assertThat(card.title()).isEqualTo("가장 긴, 시작");
		assertThat(card.region()).isEqualTo("11");
		assertThat(card.addr1()).isEqualTo("서울특별시 중구 을지로 281");
		assertThat(card.startDate()).isEqualTo(DEC_1);
		assertThat(card.endDate()).isEqualTo(DEC_31);
		assertThat(card.feeStatus()).isEqualTo(FeeStatus.FREE);
		assertThat(card.feeConflict() || card.addressConflict() || card.scheduleConflict() || card.hidden()).isFalse();
	}

	@Test
	void 묶인_곳은_TourAPI의_이름_사진_좌표를_쓰고_없는_값은_다른_원천으로_채운다() {
		// TourAPI가 뒤에 와도 대표는 TourAPI다. TourAPI에 전화와 요금이 없어 표준데이터 값으로 채운다.
		SourceItem standard = extra(fee(place(item(Kind.MUSEUM, "가천박물관"), null, "인천광역시 연수구 청량로102번길 40-9", "126.6601", "37.4101"),
				"0"), "032-833-4747", null);
		SourceItem tourApi = extra(place(item(Kind.MUSEUM, "가천박물관(인천)"), "28", "인천광역시 연수구 청량로102번길 40-9", "126.6600", "37.4100"),
				null, "https://tong.visitkorea.or.kr/a.jpg");
		PlaceSummary card = PlaceSummary.of(List.of(museum(standard), tour(tourApi)));
		assertThat(card.title()).isEqualTo("가천박물관(인천)");
		assertThat(card.imageUrl()).isEqualTo("https://tong.visitkorea.or.kr/a.jpg");
		assertThat(card.longitude()).isEqualByComparingTo("126.6600");
		assertThat(card.latitude()).isEqualByComparingTo("37.4100");
		assertThat(card.tel()).isEqualTo("032-833-4747");
		assertThat(card.feeStatus()).isEqualTo(FeeStatus.FREE);
		assertThat(card.feeConflict()).isFalse();
		assertThat(card.addressConflict()).isFalse();
	}

	@Test
	void 좌표는_한_원천의_경도와_위도를_쌍으로_쓴다() {
		SourceItem tourApi = place(item(Kind.MUSEUM, "박물관"), "11", "서울특별시 종로구", null, null);
		SourceItem standard = place(item(Kind.MUSEUM, "박물관"), null, "서울특별시 종로구", "126.98", "37.57");
		PlaceSummary card = PlaceSummary.of(List.of(tour(tourApi), museum(standard)));
		assertThat(card.longitude()).isEqualByComparingTo("126.98");
		assertThat(card.latitude()).isEqualByComparingTo("37.57");
	}

	@Test
	void 글자_무료와_숫자_0은_충돌이_아니고_무료다() {
		PlaceSummary card = PlaceSummary.of(List.of(tour(fee(item(Kind.MUSEUM, "가천박물관"), "무료")), museum(fee(item(Kind.MUSEUM, "가천박물관"), "0"))));
		assertThat(card.feeStatus()).isEqualTo(FeeStatus.FREE);
		assertThat(card.feeConflict()).isFalse();
	}

	@Test
	void 요금이_서로_다르면_고르지_않고_충돌이며_미확인이다() {
		// 클레이아크 김해미술관: TourAPI는 문장, 표준데이터는 1000이다.
		PlaceSummary card = PlaceSummary.of(List.of(tour(fee(item(Kind.MUSEUM, "클레이아크"), "- 돔하우스 5,000원 - 큐빅하우스 3,000원")),
				museum(fee(item(Kind.MUSEUM, "클레이아크"), "1000"))));
		assertThat(card.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(card.feeAmount()).isNull();
		assertThat(card.feeConflict()).isTrue();
	}

	@Test
	void 조건_붙은_무료와_0원이_묶이면_충돌도_무료도_아니고_미확인이다() {
		// 국립중앙박물관: 표준데이터는 0, TourAPI는 "무료※ 단, 유료 특별 전시 제외". 무료만 보기에 넣지 않고 목록은 '요금은 상세에서'다.
		PlaceSummary card = PlaceSummary.of(List.of(tour(fee(item(Kind.MUSEUM, "국립중앙박물관"), "무료※ 단, 유료 특별 전시 제외")),
				museum(fee(item(Kind.MUSEUM, "국립중앙박물관"), "0"))));
		assertThat(card.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(card.feeAmount()).isNull();
		assertThat(card.feeConflict()).isFalse();
	}

	@Test
	void 문장_안에_같은_금액이_있으면_그_금액이_카드_값이다() {
		PlaceSummary card = PlaceSummary.of(List.of(tour(fee(item(Kind.MUSEUM, "강화역사박물관"), "[개인]- 일반 3,000원- 어린이 2,000원")),
				museum(fee(item(Kind.MUSEUM, "강화역사박물관"), "3000"))));
		assertThat(card.feeStatus()).isEqualTo(FeeStatus.PAID);
		assertThat(card.feeAmount()).isEqualByComparingTo("3000");
		assertThat(card.feeConflict()).isFalse();
	}

	@Test
	void 한쪽만_요금을_주면_충돌이_아니다() {
		PlaceSummary card = PlaceSummary.of(List.of(tour(item(Kind.MUSEUM, "박물관")), museum(fee(item(Kind.MUSEUM, "박물관"), "3000"))));
		assertThat(card.feeStatus()).isEqualTo(FeeStatus.PAID);
		assertThat(card.feeAmount()).isEqualByComparingTo("3000");
		assertThat(card.feeConflict()).isFalse();
	}

	@Test
	void 기간이_서로_다르면_일정은_미확인이고_충돌이다() {
		// 함평 겨울빛축제: TourAPI 12-18~12-31, 표준데이터 12-01~01-01
		PlaceSummary card = PlaceSummary.of(List.of(tour(dates(item(Kind.FESTIVAL, "함평 겨울빛축제"), DEC_18, DEC_31)),
				new Entry("FESTIVAL_STD", dates(item(Kind.FESTIVAL, "함평 겨울빛축제"), DEC_1, JAN_1), false)));
		assertThat(card.startDate()).isNull();
		assertThat(card.endDate()).isNull();
		assertThat(card.scheduleConflict()).isTrue();
	}

	@Test
	void 주소는_대표_하나를_두고_정말_다를_때만_충돌로_표시한다() {
		PlaceSummary card = PlaceSummary.of(List.of(tour(place(item(Kind.FESTIVAL, "축제"), "12", "전남광주통합특별시 함평군 함평읍 곤재로 27", null, null)),
				new Entry("FESTIVAL_STD", place(item(Kind.FESTIVAL, "축제"), null, "전라남도 함평군 함평읍 곤재로 27 엑스포공원", null, null), false)));
		assertThat(card.addr1()).isEqualTo("전남광주통합특별시 함평군 함평읍 곤재로 27");
		// 시도 이름 표기와 뒤에 붙은 장소 이름만 다른 주소는 같은 주소다(2026-12-23 결정, Links.sameAddress).
		assertThat(card.addressConflict()).isFalse();
		assertThat(card.region()).isEqualTo("12");
		// 건물 번호가 다르면 충돌이다.
		PlaceSummary other = PlaceSummary.of(List.of(tour(place(item(Kind.FESTIVAL, "축제"), "12", "전남광주통합특별시 함평군 함평읍 곤재로 27", null, null)),
				new Entry("FESTIVAL_STD", place(item(Kind.FESTIVAL, "축제"), null, "전라남도 함평군 함평읍 곤재로 31", null, null), false)));
		assertThat(other.addressConflict()).isTrue();
	}

	@Test
	void 원천_하나라도_숨김이면_숨긴다() {
		SourceItem item = item(Kind.CULTURAL_SITE, "송광사(순천)");
		assertThat(PlaceSummary.of(List.of(new Entry("TOURAPI", item, true))).hidden()).isTrue();
		assertThat(PlaceSummary.of(List.of(new Entry("TOURAPI", item, true), museum(item))).hidden()).isTrue();
		assertThat(PlaceSummary.of(List.of(tour(item))).hidden()).isFalse();
	}

	@Test
	void 종류가_정해지지_않은_대상은_종류가_비어_목록에_나오지_않는다() {
		assertThat(PlaceSummary.of(List.of(tour(item(null, "검토 대기")))).kind()).isNull();
		// 대표의 종류가 비었으면 다른 원천의 종류를 쓴다.
		assertThat(PlaceSummary.of(List.of(tour(item(null, "박물관")), museum(item(Kind.MUSEUM, "박물관")))).kind()).isEqualTo(Kind.MUSEUM);
	}

	// ---- 지역 맞추기 ----

	@Test
	void TourAPI_시도_코드는_그대로_쓴다() {
		assertThat(Regions.of("11", "서울특별시 종로구")).isEqualTo("11");
		assertThat(Regions.of("36110", "세종특별자치시 연기면")).isEqualTo("36110");
		// 주소 첫 단어가 시도가 아니어도 코드가 있으면 된다(실제 값: 12, '능주면 …').
		assertThat(Regions.of("12", "능주면 학포로")).isEqualTo("12");
	}

	@Test
	void 코드가_없으면_주소_첫_단어로_맞춘다() {
		assertThat(Regions.of(null, "서울특별시 중구 을지로 281")).isEqualTo("11");
		assertThat(Regions.of(null, "경기도 하남시 덕풍동 617")).isEqualTo("41");
		assertThat(Regions.of(null, "강원특별자치도 정선군")).isEqualTo("51");
		assertThat(Regions.of(null, "전북특별자치도 전주시")).isEqualTo("52");
		assertThat(Regions.of(null, "전라북도 군산시")).isEqualTo("52");
		assertThat(Regions.of(null, "세종특별시 조치원읍")).isEqualTo("36110");
		assertThat(Regions.of(null, "경상남도 김해시")).isEqualTo("48");
		assertThat(Regions.of(null, "경상북도 경주시")).isEqualTo("47");
		assertThat(Regions.of(null, "충청남도 공주시")).isEqualTo("44");
		assertThat(Regions.of(null, "충청북도 청주시")).isEqualTo("43");
		assertThat(Regions.of(null, "제주특별자치도 제주시")).isEqualTo("50");
	}

	@Test
	void 전남과_광주는_통합특별시_하나로_맞춘다() {
		assertThat(Regions.of(null, "전남광주통합특별시 함평군")).isEqualTo("12");
		assertThat(Regions.of(null, "전라남도 순천시")).isEqualTo("12");
		assertThat(Regions.of(null, "광주광역시 북구")).isEqualTo("12");
	}

	@Test
	void 띄어쓰기_없이_붙은_주소와_줄임_이름도_맞춘다() {
		assertThat(Regions.of(null, "강원특별자치도양구군 양구읍")).isEqualTo("51");
		assertThat(Regions.of(null, "충청남도서산시해미면한서1로46")).isEqualTo("44");
		assertThat(Regions.of(null, "서울 종로구 삼청로")).isEqualTo("11");
		assertThat(Regions.of(null, "서울시 종로구")).isEqualTo("11");
		assertThat(Regions.of(null, "경남 김해시")).isEqualTo("48");
		assertThat(Regions.of(null, "전남광주 나주시")).isEqualTo("12");
	}

	@Test
	void 맞출_수_없으면_지역은_미확인이다() {
		assertThat(Regions.of(null, null)).isNull();
		assertThat(Regions.of(null, " ")).isNull();
		assertThat(Regions.of(null, "능주면 학포로")).isNull();
		// '광주'만으로는 광주광역시인지 경기도 광주시인지 알 수 없다.
		assertThat(Regions.of(null, "광주 북구")).isNull();
		assertThat(Regions.of(null, "광주시 초월읍")).isNull();
		// 모르는 코드는 믿지 않고 주소를 본다.
		assertThat(Regions.of("99", "부산광역시 해운대구")).isEqualTo("26");
		assertThat(Regions.of("99", "어딘가")).isNull();
	}

	@Test
	void 지역_이름은_열여섯_개다() {
		assertThat(Regions.ALL).hasSize(16);
		assertThat(Regions.name("12")).isEqualTo("전남광주");
		assertThat(Regions.name("36110")).isEqualTo("세종");
		assertThat(Regions.name(null)).isNull();
	}

}
