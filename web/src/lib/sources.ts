/* 데이터 출처 화면에 적는 원천 다섯(docs/data.md '원천' 표와 '이용 조건과 출처 표기'). */

export type Source = {
  /** 서버가 쓰는 원천 이름(업데이트 날짜를 찾을 때 쓴다). */
  id: string;
  name: string;
  by: string;
  use: string;
  terms: string;
  url: string;
};

export const SOURCES: Source[] = [
  {
    id: "TOURAPI",
    name: "국문 관광정보 서비스 (TourAPI)",
    by: "한국관광공사",
    use: "축제·행사·전시·박물관·문화관광지, 사진",
    terms: "이용허락 제한 없음. 사진은 공공누리 제1유형만 써요.",
    url: "https://www.data.go.kr/data/15101578/openapi.do",
  },
  {
    id: "FESTIVAL_STD",
    name: "전국문화축제표준데이터",
    by: "지방자치단체 등(항목마다 달라요)",
    use: "축제 일정과 장소 보완",
    terms: "공공누리 제1유형(출처 표시)",
    url: "https://www.data.go.kr/data/15013104/standard.do",
  },
  {
    id: "MUSEUM_STD",
    name: "전국박물관미술관정보표준데이터",
    by: "지방자치단체 등(항목마다 달라요)",
    use: "박물관·미술관 운영시간과 요금 보완",
    terms: "공공누리 제1유형(출처 표시)",
    url: "https://www.data.go.kr/data/15017323/standard.do",
  },
  {
    id: "KCISA_EXHIBITION",
    name: "전시정보(통합)",
    by: "국립중앙박물관·국립현대미술관 등 전시 기관",
    use: "국립 박물관·미술관 등의 기간 전시",
    terms: "이용허락범위 제한 없음",
    url: "https://www.data.go.kr/data/15105037/openapi.do",
  },
  {
    id: "CULTURE_INFO",
    name: "한눈에보는문화정보조회서비스",
    by: "한국문화정보원",
    use: "기간 전시. 데이터 제공이 끝나 2026년 12월 29일까지 받은 전시만 끝나는 날까지 보여 드려요.",
    terms: "이용허락범위 제한 없음",
    url: "https://www.data.go.kr/data/15138937/openapi.do",
  },
];
