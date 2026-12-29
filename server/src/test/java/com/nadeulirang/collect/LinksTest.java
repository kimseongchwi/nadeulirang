package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Fees.Fee;
import com.nadeulirang.collect.Links.Conflict;
import com.nadeulirang.collect.Links.Decision;
import com.nadeulirang.collect.Links.Grade;
import com.nadeulirang.collect.Links.Member;

/**
 * 원천끼리 잇기 규칙(docs/data.md '식별과 중복'의 '원천끼리 합치기', '최신 값 고르기').
 * 후보는 뽑기만 하고, 사람이 검토 파일에 '같음'이라고 적은 것만 묶는다.
 */
class LinksTest {

	private static SourceItem item(String title, String address, String longitude, String latitude, String feeText) {
		Fee fee = Fees.parse(feeText);
		return new SourceItem("id", null, null, null, null, Kind.MUSEUM, title, address, null, null, null,
				longitude == null ? null : new BigDecimal(longitude), latitude == null ? null : new BigDecimal(latitude), null, null,
				null, null, false, feeText, fee.amount(), fee.status(), false, LocalDateTime.of(2026, 1, 1, 0, 0));
	}

	private static SourceItem at(String title, String address, String longitude, String latitude) {
		return item(title, address, longitude, latitude, null);
	}

	// ---- 후보 등급 ----

	@Test
	void 이름과_주소가_같고_가까우면_가장_확실한_후보다() {
		// 괄호와 공백은 견주기 전에 지운다.
		SourceItem tour = at("국립 경찰박물관", "서울특별시 종로구 새문안로 41 (신문로2가)", "126.9690", "37.5700");
		SourceItem standard = at("국립경찰박물관", "서울특별시 종로구 새문안로 41", "126.9692", "37.5701");
		assertThat(Links.grade(tour, standard)).contains(Grade.SAME_NAME_ADDRESS);
	}

	@Test
	void 이름이_같아도_후보일_뿐이고_주소가_다르면_등급이_낮다() {
		SourceItem tour = at("청암박물관", "경기도 어느시 가로 1", "127.0000", "37.0000");
		assertThat(Links.grade(tour, at("청암박물관", "경기도 어느시 나로 9", "127.0010", "37.0010"))).contains(Grade.SAME_NAME_NEAR);
		// 500m를 넘거나 좌표가 없으면 이름이 같아도 멀리 있는 후보다(전국에 같은 이름이 있을 수 있다).
		assertThat(Links.grade(tour, at("청암박물관", "경기도 어느시 가로 1", "127.0100", "37.0000"))).contains(Grade.SAME_NAME_FAR);
		assertThat(Links.grade(tour, at("청암박물관", "부산광역시 어느구 다로 3", "129.0000", "35.0000"))).contains(Grade.SAME_NAME_FAR);
		assertThat(Links.grade(tour, at("청암박물관", "경기도 어느시 가로 1", null, null))).contains(Grade.SAME_NAME_FAR);
	}

	@Test
	void 한쪽_이름이_다른_쪽에_들어_있으면_가까울_때만_후보다() {
		SourceItem tour = at("보석박물관", "전북특별자치도 익산시 왕궁면 호반로 8", "127.1000", "35.9900");
		assertThat(Links.grade(tour, at("익산 보석박물관", "전북특별자치도 익산시 호반로 8", "127.1001", "35.9900"))).contains(Grade.PART_NAME_NEAR);
		assertThat(Links.grade(tour, at("익산 보석박물관", "전북특별자치도 익산시 호반로 8", "127.2000", "35.9900"))).isEmpty();
		// 세 글자 이하 이름('박물관' 등)은 어디에나 들어 있어서 포함으로 보지 않는다.
		assertThat(Links.grade(at("박물관", "가로 1", "127.1000", "35.9900"), at("익산 보석박물관", "나로 2", "127.1001", "35.9900"))).isEmpty();
	}

	@Test
	void 주소만_같고_이름이_다르면_가장_약한_후보다() {
		// 한 주소에 여러 시설이 있는 곳이 많다(경기도박물관 / 경기도어린이박물관).
		SourceItem tour = at("경기도박물관", "경기도 용인시 기흥구 상갈로 6", "127.1070", "37.2580");
		assertThat(Links.grade(tour, at("백남준아트센터", "경기도 용인시 기흥구 상갈로 6", "127.1100", "37.2690"))).contains(Grade.SAME_ADDRESS);
	}

	@Test
	void 이름도_주소도_다르면_가까워도_후보가_아니다() {
		SourceItem tour = at("재미난 박물관", "인천광역시 중구 가로 1", "126.6200", "37.4700");
		assertThat(Links.grade(tour, at("대불호텔전시관", "인천광역시 중구 나로 2", "126.6201", "37.4701"))).isEmpty();
		assertThat(Links.grade(at(null, null, null, null), at(null, null, null, null))).isEmpty();
	}

	@Test
	void 거리는_미터로_잰다() {
		// 위도 0.001도는 약 111m다.
		assertThat(Links.meters(at("가", "나", "127.0", "37.000"), at("가", "나", "127.0", "37.001"))).isBetween(110, 112);
		assertThat(Links.meters(at("가", "나", null, null), at("가", "나", "127.0", "37.001"))).isNull();
	}

	// ---- 검토 파일 ----

	@Test
	void 검토_파일에서_결정이_적힌_줄만_읽는다() {
		List<Decision> decisions = Links.parseReview(List.of(
				"# 설명 줄",
				"결정\tTourAPI contentid\t표준 source_id\t검토일\t메모",
				"",
				"같음\t130841\t클레이아크김해미술관|경상남도김해시진례면분청로21|클레이아크김해미술관\t2026-12-20\t메모",
				"다름\t111\t가|나|다\t2026-12-20",
				"\t222\t라|마|바\t\t아직 정하지 않은 줄"));
		assertThat(decisions).containsExactly(
				new Decision(true, "130841", "클레이아크김해미술관|경상남도김해시진례면분청로21|클레이아크김해미술관"),
				new Decision(false, "111", "가|나|다"));
	}

	// ---- 묶인 뒤의 충돌 ----

	@Test
	void 시도_이름만_다르거나_뒤에_장소_이름이_붙은_주소는_같은_주소다() {
		// 함평 겨울빛축제: TourAPI는 새 시도 이름과 장소 이름까지, 표준데이터는 옛 시도 이름으로 적는다(2026-12-23 결정).
		assertThat(Links.sameAddress("전남광주통합특별시 함평군 함평읍 곤재로 27 함평엑스포공원 및 읍 시가지 일원", "전라남도 함평군 함평읍 곤재로 27")).isTrue();
		assertThat(Links.sameAddress("광주광역시 동구 백서로 160(학동)", "전남광주통합특별시 동구 백서로 160 (학동)")).isTrue();
		assertThat(Links.sameAddress("전라북도 순창군 순창읍 장류로 43", "전북특별자치도 순창군 순창읍 장류로 43")).isTrue();
		assertThat(Links.sameAddress("세종특별시 전의면 금사길75", "세종특별자치시 전의면 금사길 75")).isTrue();
		assertThat(Links.sameAddress("인천광역시 미추홀구 매소홀로 618", "인천광역시 미추홀구 매소홀로 618 문학경기장")).isTrue();
		// 건물 번호가 다르면 다른 주소다. 번호 뒤에 숫자나 '-'가 이어지는 것은 장소 이름이 아니다.
		assertThat(Links.sameAddress("강원특별자치도 화천군 화천읍 산천어길 13", "강원특별자치도 화천군 화천읍 산천어길 137")).isFalse();
		assertThat(Links.sameAddress("서울특별시 중구 대동로 1", "서울특별시 중구 대동로 1-2")).isFalse();
		assertThat(Links.sameAddress("부산광역시 동래구 복천로 63(복천동)", "부산광역시 동래구 복천로 66 (복천동)")).isFalse();
		// 시도가 다르면 다른 주소다. 구 이름이 다른 것도 그대로 다르다.
		assertThat(Links.sameAddress("경기도 광주시 중앙로 1", "전남광주통합특별시 광주시 중앙로 1")).isFalse();
		assertThat(Links.sameAddress("인천광역시 제물포구 차이나타운로 56-14", "인천광역시 중구 차이나타운로 56-14")).isFalse();
	}

	@Test
	void 도로명과_번호가_같고_가까우면_가운데_이름만_달라도_같은_주소다() {
		// 2026-12-29 실제 값. 인천은 구가 바뀌었고, 당진은 읍을 빼고 적었다.
		assertThat(near("인천광역시 제물포구 신포로23번길 89", "인천광역시 중구 신포로23번길 89")).isTrue();
		assertThat(near("충청남도 당진시 안틀모시길 11", "충청남도 당진시 송악읍 안틀모시길11")).isTrue();
		assertThat(near("울산광역시 울주군 외고산1길 4-19", "울산광역시 울주군 온양읍 외고산1길 4-19")).isTrue();
		assertThat(near("경상북도 예천군 복골길 150 예천박물관", "경상북도 예천군 감천면 복골길 150")).isTrue();
		assertThat(near("강원특별자치도 양구군 방산면 평화로 5182", "강원특별자치도양구군 방산면 평화로 5182")).isTrue();
		assertThat(near("경기도 광주시 문형산길 76 (신현동)", "경기도 광주시 오포읍 문형산길 76(신현리, 초고빌라)")).isTrue();
		// 번호나 도로명이 다르면 가까워도 다른 주소다.
		assertThat(near("부산광역시 동래구 복천로 66", "부산광역시 동래구 복천로 63")).isFalse();
		assertThat(near("경상남도 산청군 금서면 동의보감로555번길 61", "경상남도 산청군 금서면 동의보감로555번길 45-6")).isFalse();
		assertThat(near("충청남도 천안시 동남구 양지말길 11-14", "충청남도 천안시 동남구 양지말1길 11-14")).isFalse();
		// 도로명과 번호가 같아도 멀거나 좌표가 없으면 다른 주소로 둔다(중앙로는 어디에나 있다).
		assertThat(Links.samePlace(at("가", "경기도 광주시 중앙로 1", "127.2", "37.4"), at("가", "경기도 고양시 중앙로 1", "126.8", "37.6"))).isFalse();
		assertThat(Links.samePlace(at("가", "경기도 광주시 중앙로 1", null, null), at("가", "경기도 고양시 중앙로 1", null, null))).isFalse();
	}

	@Test
	void 축제는_500m_안의_다른_번지를_같은_행사장으로_본다() {
		// 2026-12-29 실제 값. 거리나 공원 일대에서 열려 원천마다 그 안의 다른 번지를 적었다.
		assertThat(Links.samePlace(festival("부산광역시 중구 광복로 72-1 (광복동2가)", "129.0327114585", "35.0985979131"),
				festival("부산광역시 중구 광복중앙로 2", "129.0314651000", "35.0995432000"))).isTrue();
		// 수성못과 수성구청은 3km 넘게 떨어져 있다.
		assertThat(Links.samePlace(festival("대구광역시 수성구 무학로 112", "128.6205782501", "35.8293753137"),
				festival("대구광역시 수성구 달구벌대로 2450", "128.6306298000", "35.8582000800"))).isFalse();
	}

	private static SourceItem festival(String address, String longitude, String latitude) {
		return new SourceItem("id", null, null, null, null, Kind.FESTIVAL, "축제", address, null, null, null, new BigDecimal(longitude),
				new BigDecimal(latitude), null, null, null, null, false, null, null, com.nadeulirang.collect.Fees.FeeStatus.UNKNOWN, false, null);
	}

	private static boolean near(String a, String b) {
		return Links.samePlace(at("가", a, "127.0000", "37.0000"), at("가", b, "127.0010", "37.0010"));
	}

	@Test
	void 묶인_두_원천의_요금과_주소가_다르면_고르지_않고_충돌로_둔다() {
		// 클레이아크 김해미술관: 표준은 성인 1,000원·분청로 21, TourAPI는 큐빅하우스 3,000원·분청로 25다.
		Member tour = new Member("TOURAPI", item("클레이아크 김해미술관", "경상남도 김해시 진례면 분청로 25",
				"128.7457", "35.2508", "- 돔하우스 5,000원(공사에 따른 휴관)- 큐빅하우스 3,000원"));
		Member standard = new Member("MUSEUM_STD", item("클레이아크 김해미술관", "경상남도 김해시 진례면 분청로 21", "128.7458", "35.2509", "1000"));
		assertThat(Links.conflict(List.of(tour, standard))).isEqualTo(new Conflict(true, true, false));
	}

	@Test
	void 숫자_금액끼리_달라도_충돌이다() {
		Member tour = new Member("TOURAPI", item("가", "가로 1", null, null, "3000"));
		Member standard = new Member("MUSEUM_STD", item("가", "가로 1 (나동)", null, null, "1000"));
		assertThat(Links.conflict(List.of(tour, standard))).isEqualTo(new Conflict(true, false, false));
	}

	@Test
	void 한쪽이_값을_주지_않았으면_충돌이_아니다() {
		// 모르는 것과 다른 것은 다르다. TourAPI 요금을 아직 받지 않은 곳은 표준의 값만 있다.
		Member tour = new Member("TOURAPI", item("가", null, null, null, null));
		Member standard = new Member("MUSEUM_STD", item("가", "가로 1", null, null, "0"));
		assertThat(Links.conflict(List.of(tour, standard))).isEqualTo(new Conflict(false, false, false));
		assertThat(Links.conflict(List.of(standard))).isEqualTo(new Conflict(false, false, false));
	}

	@Test
	void 값이_같으면_충돌이_아니다() {
		Member tour = new Member("TOURAPI", item("가", "가로 1 (나동)", null, null, "1000"));
		Member standard = new Member("MUSEUM_STD", item("가", "가로 1", null, null, "1000"));
		assertThat(Links.conflict(List.of(tour, standard))).isEqualTo(new Conflict(false, false, false));
	}

	// ---- 기간이 있는 대상(축제·행사) ----

	private static SourceItem dated(String title, String address, String start, String end) {
		return new SourceItem("id", null, null, null, null, Kind.FESTIVAL, title, address, null, null, null, new BigDecimal("127.0"),
				new BigDecimal("37.0"), null, null, java.time.LocalDate.parse(start), java.time.LocalDate.parse(end), false, null, null,
				Fees.FeeStatus.UNKNOWN, false, LocalDateTime.of(2026, 1, 1, 0, 0));
	}

	@Test
	void 기간이_하루도_겹치지_않으면_같은_이름이어도_다른_회차라_후보가_아니다() {
		SourceItem tour = dated("겨울빛축제", "가로 1", "2026-12-18", "2026-12-31");
		assertThat(Links.grade(tour, dated("겨울빛축제", "가로 1", "2025-12-01", "2026-01-01"))).isEmpty();
		// 기간이 다르게 적혀 있어도 겹치면 후보다(함평 겨울빛축제: TourAPI 12-18~12-31, 표준 12-01~01-01).
		assertThat(Links.grade(tour, dated("겨울빛축제", "가로 1", "2026-12-01", "2027-01-01"))).contains(Grade.SAME_NAME_ADDRESS);
		// 한쪽에 기간이 없으면 기간으로 거르지 않는다.
		assertThat(Links.grade(tour, at("겨울빛축제", "가로 1", "127.0", "37.0"))).contains(Grade.SAME_NAME_ADDRESS);
	}

	@Test
	void 묶인_두_원천의_기간이_다르면_일정_충돌이다() {
		Member tour = new Member("TOURAPI", dated("겨울빛축제", "가로 1", "2026-12-18", "2026-12-31"));
		Member standard = new Member("FESTIVAL_STD", dated("겨울빛축제", "가로 1", "2026-12-01", "2027-01-01"));
		assertThat(Links.conflict(List.of(tour, standard))).isEqualTo(new Conflict(false, false, true));
		Member same = new Member("FESTIVAL_STD", dated("겨울빛축제", "가로 1", "2026-12-18", "2026-12-31"));
		assertThat(Links.conflict(List.of(tour, same))).isEqualTo(new Conflict(false, false, false));
	}

}
