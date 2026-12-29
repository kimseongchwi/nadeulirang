package com.nadeulirang.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.nadeulirang.collect.Fees.FeeStatus;
import com.nadeulirang.collect.ValueReview.Claim;
import com.nadeulirang.collect.ValueReview.Field;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 전시정보(통합)의 규칙(docs/data.md '전시정보(통합)'). 값은 2026-12-29에 받은 응답에서 가져왔다. */
class KcisaTest {

	private static final ObjectMapper JSON = new ObjectMapper();
	private static final LocalDate TODAY = LocalDate.of(2026, 12, 29);

	/** 칸은 '이름=값'으로 준다. 주지 않은 칸은 원천처럼 null이다. */
	private static JsonNode row(String institution, String id, String... fields) {
		var node = JSON.createObjectNode().put("CNTC_INSTT_NM", institution).put("LOCAL_ID", id);
		for (String name : List.of("TITLE", "COLLECTED_DATE", "URL", "EVENT_SITE", "CHARGE", "PERIOD", "EVENT_PERIOD", "CONTACT_POINT", "DESCRIPTION")) {
			node.putNull(name);
		}
		for (String field : fields) {
			String[] pair = field.split("=", 2);
			node.put(pair[0], pair[1]);
		}
		return node;
	}

	private static SourceItem item(JsonNode... rows) {
		return KcisaMapper.toItem(KcisaMapper.key(rows[0]), List.of(rows));
	}

	@Test
	void 국립중앙박물관이_다시_실은_지방박물관_전시는_그_박물관의_전시와_같은_열쇠다() {
		assertThat(KcisaMapper.key(row("국립중앙박물관", "3924394", "URL=https://jinju.museum.go.kr/kor/html/sub02/0202.html?mode=V&mng_no=157")))
				.isEqualTo("국립진주박물관|157")
				.isEqualTo(KcisaMapper.key(row("국립진주박물관", "157", "URL=https://jinju.museum.go.kr/kor/html/sub02/0202.html?mode=V&mng_no=157")));
		// 경주는 LOCAL_ID(787)가 주소의 번호(226)와 다르다. 주소의 번호를 쓴다.
		assertThat(KcisaMapper.key(row("국립경주박물관", "787", "URL=https://gyeongju.museum.go.kr/kor/html/sub02/0202.html?mode=VD&cp_gubun=P&d_mng_no=226")))
				.isEqualTo("국립경주박물관|226");
		assertThat(KcisaMapper.key(row("국립중앙박물관", "1", "URL=http://naju.museum.go.kr/prog/spclexht/B/kor/view.do?spclExhtId=SPCLEXHT_00000000046")))
				.isEqualTo("국립나주박물관|SPCLEXHT_00000000046");
		// 국립중앙박물관 자신의 전시
		assertThat(KcisaMapper.key(row("국립중앙박물관", "3763677", "URL=https://www.museum.go.kr/MUSEUM/contents/M0202010000.do?exhiSpThemId=1")))
				.isEqualTo("국립중앙박물관|3763677");
		assertThat(KcisaMapper.key(row("예술의전당", "10029872"))).isEqualTo("예술의전당|10029872");
	}

	@Test
	void 기간은_PERIOD에도_EVENT_PERIOD에도_온다() {
		assertThat(item(row("국립현대미술관", "1", "TITLE=가", "PERIOD=2026-12-17~2027-05-09"))).satisfies(i -> {
			assertThat(i.startDate()).isEqualTo("2026-12-17");
			assertThat(i.endDate()).isEqualTo("2027-05-09");
		});
		assertThat(item(row("한국영상자료원", "1", "TITLE=가", "PERIOD=20261113~20270227")).endDate()).isEqualTo("2027-02-27");
		assertThat(item(row("국립공주박물관", "1", "TITLE=가", "PERIOD=2026-10-27 00:00:00 ~ 2027-02-21 00:00:00")).endDate()).isEqualTo("2027-02-21");
		assertThat(item(row("국립한글박물관", "1", "TITLE=가", "PERIOD= ", "EVENT_PERIOD=2026-10-07 ~ 2027-02-14")).endDate()).isEqualTo("2027-02-14");
		// 끝이 없거나 거꾸로면 미확인이다.
		assertThat(item(row("국립부여박물관", "1", "TITLE=가", "PERIOD=2027-01-26 ~ ")).endDate()).isNull();
		assertThat(item(row("국립부여박물관", "1", "TITLE=가", "PERIOD=2027-01-26~2026-01-01")).startDate()).isNull();
		// 기간 칸에 운영시간만 있으면 날짜가 아니다.
		assertThat(item(row("예술의전당", "1", "TITLE=가", "EVENT_PERIOD=10:00 ~ 19:00 (※ 매주 월요일 휴관)")).startDate()).isNull();
	}

	@Test
	void 가장_최근에_모은_행을_쓰고_박물관이_직접_올린_것이_다시_실은_것보다_앞이다() {
		String url = "URL=https://chuncheon.museum.go.kr/view.do?spclExhtId=SPCLEXHT_1";
		SourceItem item = item(row("국립중앙박물관", "2684287", url, "TITLE=강원의 불교미술", "COLLECTED_DATE=2026-12-20 00:10:00", "EVENT_PERIOD=2025-11-25~2028-12-31"),
				row("국립춘천박물관", "SPCLEXHT_1", url, "TITLE=강원의 불교미술(옛)", "COLLECTED_DATE=2025-11-01 00:10:00", "PERIOD=2025-11-25~2026-06-30"),
				row("국립춘천박물관", "SPCLEXHT_1", url, "TITLE=강원의 불교미술", "COLLECTED_DATE=2026-01-01 00:10:00", "PERIOD=2025-11-25~2026-12-31"));
		assertThat(item.title()).isEqualTo("강원의 불교미술");
		assertThat(item.endDate()).isEqualTo("2026-12-31");
		assertThat(item.scheduleConflict()).isFalse();
		// 박물관이 끝나는 날을 비웠으면, 다시 실은 쪽의 예전 날짜로 메우지 않는다.
		String buyeo = "URL=https://buyeo.museum.go.kr/speclExhibit/view.do?speclExhibitMngSn=2604070001";
		assertThat(item(row("국립부여박물관", "2604070001", buyeo, "TITLE=재개관", "PERIOD=2027-01-26 ~ "),
				row("국립중앙박물관", "3496112", buyeo, "TITLE=재개관", "EVENT_PERIOD=2026-12-15~2027-12-31")).endDate()).isNull();
	}

	@Test
	void 주소는_여는_곳의_것이다() {
		assertThat(item(row("국립현대미술관", "1", "TITLE=가", "EVENT_SITE=덕수궁")).addr1()).isEqualTo("서울특별시 중구 세종대로 99");
		assertThat(item(row("국립현대미술관", "1", "TITLE=가", "EVENT_SITE=어린이미술관")).addr1()).isEqualTo("경기도 과천시 광명로 313");
		assertThat(item(row("국립진주박물관", "1", "TITLE=가", "EVENT_SITE=기획전시실"))).satisfies(i -> {
			assertThat(i.addr1()).isEqualTo("경상남도 진주시 남강로 626-35");
			assertThat(Regions.of(i.sidoCode(), i.addr1())).isEqualTo("48");
			assertThat(i.longitude()).isNotNull();
		});
		// 국립한글박물관은 다른 건물에서 전시를 연다.
		assertThat(item(row("국립한글박물관", "1", "TITLE=가", "EVENT_SITE=국립세계문자박물관 1층 특별전시실(인천광역시 센트럴로 217)")).addr1())
				.isEqualTo("인천광역시 연수구 센트럴로 217");
		// 어디인지 알 수 없으면 자기 건물이라고 짐작하지 않는다.
		assertThat(item(row("국립한글박물관", "1", "TITLE=가", "EVENT_SITE=어느 도서관")).addr1()).isNull();
		assertThat(item(row("한국예술종합학교", "1", "TITLE=가")).addr1()).isNull();
	}

	@Test
	void 가볼_수_없거나_정해지지_않은_것은_전시로_보지_않는다() {
		assertThat(item(row("국립진주박물관", "1", "TITLE=두 충무공 이야기")).kind()).isEqualTo(Kind.EXHIBITION);
		assertThat(item(row("국립경주박물관", "787", "TITLE=금관의 나라", "EVENT_SITE=중국 상하이 박물관 동관 특별전시실 2")).kind()).isNull();
		assertThat(item(row("국립대구박물관", "142", "TITLE=고대 유물에 담긴 나무이야기(가제)")).kind()).isNull();
		// 같은 전시를 영어로 한 번 더 올린 것
		assertThat(item(row("국립한글박물관", "678", "TITLE=FROM 1926 TO INFINITY", "EVENT_SITE=National Museum of Korean Contemporary History")).kind()).isNull();
		assertThat(item(row("국립현대미술관", "1", "TITLE=MMCA", "EVENT_SITE=서울")).kind()).isEqualTo(Kind.EXHIBITION);
	}

	@Test
	void 이름과_요금과_연락처를_다듬는다() {
		SourceItem item = item(row("국립아시아문화전당", "1", "TITLE=ACC 도서관 특별전<br/>&lt;아시아의 겨울&gt;​", "CHARGE=성인 13,000원 / 청소년 10,000원<br/>",
				"CONTACT_POINT=1899-5566 <br/>※ 단체문의(전화) : 02-312-7613"));
		assertThat(item.title()).isEqualTo("ACC 도서관 특별전 <아시아의 겨울>");
		assertThat(item.tel()).isEqualTo("1899-5566");
		assertThat(item.feeText()).isEqualTo("성인 13,000원 / 청소년 10,000원");
		assertThat(item.feeStatus()).isEqualTo(FeeStatus.UNKNOWN);
		assertThat(item(row("국립현대미술관", "1", "TITLE=<이어진 보람>", "CHARGE=8,000원"))).satisfies(i -> {
			assertThat(i.title()).isEqualTo("<이어진 보람>");
			assertThat(i.feeAmount()).isEqualByComparingTo("8000");
		});
		assertThat(item(row("국립대구박물관", "1", "TITLE=가", "CHARGE=무료")).feeStatus()).isEqualTo(FeeStatus.FREE);
		assertThat(item(row("국립대구박물관", "1", "TITLE=가", "CHARGE=-")).feeText()).isNull();
	}

	@Test
	void 끝난_전시와_기간을_모르는_전시는_새로_담지_않는다() {
		assertThat(KcisaMapper.worthSaving(item(row("국립진주박물관", "1", "TITLE=가", "PERIOD=2026-09-22~2026-12-29")), TODAY)).isTrue();
		assertThat(KcisaMapper.worthSaving(item(row("국립진주박물관", "1", "TITLE=가", "PERIOD=2026-09-22~2026-12-28")), TODAY)).isFalse();
		assertThat(KcisaMapper.worthSaving(item(row("국립부여박물관", "1", "TITLE=가", "PERIOD=2027-01-26 ~ ")), TODAY)).isFalse();
		assertThat(KcisaMapper.worthSaving(item(row("국립대구박물관", "1", "TITLE=가(가제)", "PERIOD=2026-09-22~2027-12-28")), TODAY)).isFalse();
	}

	@Test
	void 이름_기간_장소가_모두_같으면_같은_전시를_여러_번_올린_것이다() {
		SourceItem quote = item(row("국립진주박물관", "152", "TITLE=기증 30년 기념 특별전 &#039;나의 인생 박물관&#039;", "PERIOD=2026-09-22~2027-02-28"));
		SourceItem bracket = item(row("국립진주박물관", "148", "TITLE=기증 30년 기념 특별전 &lt;나의 인생 박물관&gt;", "PERIOD=2026-09-22~2027-02-28"));
		SourceItem other = item(row("국립진주박물관", "157", "TITLE=두 충무공 이야기", "PERIOD=2026-09-22~2027-02-28"));
		assertThat(KcisaMapper.sameShow(quote)).isEqualTo(KcisaMapper.sameShow(bracket)).isNotEqualTo(KcisaMapper.sameShow(other));
	}

	@Test
	void 검토_파일의_열쇠는_하나씩만_적혀_있다() {
		var decisions = KcisaCollector.review();
		assertThat(decisions).isNotEmpty();
		assertThat(decisions.stream().map(Links.Decision::standardId)).doesNotHaveDuplicates().allMatch(key -> key.contains("|"));
		assertThat(decisions.stream().filter(Links.Decision::same).map(Links.Decision::tourApiId)).doesNotHaveDuplicates().allMatch(seq -> seq.matches("\\d+"));
	}

	@Test
	void 상세에는_장소와_운영시간과_소개를_꺼낸다() {
		Extras extras = Extras.of(KcisaMapper.SOURCE, Map.of(KcisaMapper.OPERATION, List.of(row("국립아시아문화전당", "1", "TITLE=가", "EVENT_SITE=복합전시 5관",
				"PERIOD=2026-12-18 ~ 2027-02-09", "EVENT_PERIOD=(화,목,금,일)10:00 ~ 18:00<br/> (수,토)10:00 ~ 20:00", "URL=https://www.acc.go.kr/main?a=1",
				"DESCRIPTION=<style type=\"text/css\">.t { padding: 0; }</style>&lt;style&gt;h3 {}&lt;/style&gt;&lt;p&gt;소개 글&lt;/p&gt;"))));
		assertThat(extras.venue()).isEqualTo("국립아시아문화전당 복합전시 5관");
		assertThat(extras.hours()).isEqualTo("(화,목,금,일)10:00 ~ 18:00\n(수,토)10:00 ~ 20:00");
		assertThat(extras.homepage()).isEqualTo("https://www.acc.go.kr/main?a=1");
		assertThat(extras.overview()).isEqualTo("소개 글");
		// 날짜가 적힌 칸은 운영시간이 아니다.
		assertThat(Extras.of(KcisaMapper.SOURCE, Map.of(KcisaMapper.OPERATION, List.of(row("국립공주박물관", "1", "TITLE=가",
				"EVENT_SITE=국립공주박물관 웅진백제실", "EVENT_PERIOD=2026-10-27 00:00:00 ~ 2027-02-21 00:00:00"))))).satisfies(e -> {
					assertThat(e.hours()).isNull();
					assertThat(e.venue()).isEqualTo("국립공주박물관 웅진백제실");
				});
	}

	@Test
	void 괄호_안의_안내는_줄을_나누지_않는다() {
		assertThat(Texts.plain("10:00 ~ 19:00 (※ 매주 월요일 휴관)")).isEqualTo("10:00 ~ 19:00 (※ 매주 월요일 휴관)");
		assertThat(Texts.plain("10:00 ~ 19:00※ 매주 월요일 휴관")).isEqualTo("10:00 ~ 19:00\n※ 매주 월요일 휴관");
	}

	@Test
	void 더_받지_못하는_문화정보의_값은_전시정보와_묶이면_쓰지_않는다() {
		Claim old = new Claim(CultureMapper.SOURCE, "345441", "경기도 과천시 광명로 313 국립현대미술관 과천관", "3,000원", "2025-10-02~2027-01-03");
		Claim now = new Claim(KcisaMapper.SOURCE, "국립현대미술관|1", "경기도 과천시 광명로 313", null, "2025-10-02~2027-05-30");
		assertThat(ValueReview.rejected(List.of(old, now))).containsExactly(Set.of(Field.ADDRESS, Field.SCHEDULE), Set.of());
		assertThat(ValueReview.rejected(List.of(old))).containsExactly(Set.of());
	}

}
