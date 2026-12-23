import type { Kind, PlaceQuery } from "./api";
import { dateRange, isDate, thisMonth, thisWeekend } from "./dates";

/*
 * 검색 조건(목업 최종판 '검색 결과', '검색 조건 시트'). 서버의 화면·통로와 브라우저의 시트가 함께 쓴다.
 *
 * 문제: 찾기 조건은 주소에 둔다(새로 고침·뒤로 가기·링크 공유가 그대로 되게). 주소를 읽는 곳(화면, /api/search)과
 *       주소를 만드는 곳(시트, 검색칸)이 여럿이라, 읽고 쓰는 규칙이 한곳에 있어야 서로 어긋나지 않는다.
 * 흐름: 주소 → readSearch → 조건(SearchState) → toPlaceQuery → Spring의 /api/places
 *       조건 → toParams → 주소
 * 선택: 날짜는 '오늘·이번 주말·이번 달'을 이름(when=)으로 두고 날짜로 바꾸는 일은 읽을 때 한다.
 *       링크를 다음 주에 열어도 '이번 주말'은 그 주의 주말이다. 직접 고른 날짜만 from·to로 둔다.
 *       홈의 '모두 보기'가 넘기는 from·to도 받는다. 그 날짜가 오늘·이번 주말·이번 달과 같으면 그 이름으로 본다.
 *       이 파일은 브라우저에서도 쓰므로 api.ts에서는 타입만 가져온다(api.ts는 서버에서만 쓴다).
 *       '내 주변'은 주소에 near=1이라는 표시만 둔다. 좌표는 주소에 넣지 않고 브라우저가 요청 본문으로 보낸다(lib/near.ts).
 *       날짜만 고르고 종류를 고르지 않았으면 축제·행사·전시만 찾는다. 늘 여는 곳은 어느 날짜든 모두 걸려 결과가 5천 곳을 넘는다.
 *       박물관·문화관광지는 종류에서 고르면 날짜와 함께 볼 수 있다.
 *       내 주변과 시도는 함께 고를 수 없고, 가까운 순은 내 주변일 때만 고른다.
 */

export const KINDS: Kind[] = ["FESTIVAL", "EVENT", "EXHIBITION", "MUSEUM", "CULTURAL_SITE"];

/** 기간이 있는 종류와 늘 여는 종류. */
export const DATED_KINDS: Kind[] = ["FESTIVAL", "EVENT", "EXHIBITION"];
export const PERMANENT_KINDS: Kind[] = ["MUSEUM", "CULTURAL_SITE"];

export type Sort = "ending" | "starting" | "name" | "near";

export const SORT_NAMES: Record<Sort, string> = { ending: "마감 임박순", starting: "시작일순", name: "이름순", near: "가까운 순" };

/** 늘 여는 종류만 골랐다. 끝나는 날도 시작하는 날도 없어 서버가 이름순으로 준다. */
export function onlyPermanent(kinds: Kind[]): boolean {
  return kinds.length > 0 && kinds.every((kind) => PERMANENT_KINDS.includes(kind));
}

/** 정렬의 이름. 늘 여는 곳만 볼 때의 기본 정렬은 '이름순'이다. */
export function sortName(state: SearchState): string {
  return state.sort !== "near" && onlyPermanent(state.kinds) ? "이름순" : SORT_NAMES[state.sort];
}

export type DateCond =
  | { mode: "any" }
  | { mode: "today" | "weekend" | "month" | "custom"; from: string; to: string };

export type SearchState = {
  q: string;
  kinds: Kind[];
  region: string | null;
  /** 내 주변(내 위치에서 30km 안). 참이면 region은 null이다. */
  near: boolean;
  date: DateCond;
  free: boolean;
  sort: Sort;
};

/** 조건이 하나도 없는 찾기. 정렬은 조건이 아니라서 '모두 지우기'에서도 남긴다. */
export const EMPTY_SEARCH: SearchState = {
  q: "",
  kinds: [],
  region: null,
  near: false,
  date: { mode: "any" },
  free: false,
  sort: "ending",
};

/** 고른 조건 수(필터 아이콘의 숫자). 종류·지역(내 주변 포함)·날짜·무료만을 하나씩 센다. 검색어와 정렬은 세지 않는다. */
export function conditionCount(state: SearchState): number {
  return (
    (state.kinds.length > 0 ? 1 : 0) +
    (state.near || state.region ? 1 : 0) +
    (state.date.mode !== "any" ? 1 : 0) +
    (state.free ? 1 : 0)
  );
}

/** 검색어도 조건도 없다(검색 첫 화면). 정렬만 바꾼 것도 여기에 든다. */
export function isBlankSearch(state: SearchState): boolean {
  return state.q === "" && conditionCount(state) === 0;
}

/** 서버의 q 한도와 같다. */
export const MAX_Q = 50;

type Get = (key: string) => string | undefined;

export function dateFor(mode: "today" | "weekend" | "month", today: string): DateCond {
  if (mode === "today") return { mode, from: today, to: today };
  return { mode, ...(mode === "weekend" ? thisWeekend(today) : thisMonth(today)) };
}

/** 주소의 값을 읽는다. 잘못된 값은 버리고 그 조건이 없는 것으로 본다. 지역 코드가 실제로 있는지는 부르는 쪽이 본다. */
export function readSearch(get: Get, today: string): SearchState {
  const q = (get("q") ?? "").trim().slice(0, MAX_Q);
  const kinds = KINDS.filter((kind) => (get("kinds") ?? "").split(",").includes(kind));
  const near = get("near") === "1";
  const regionText = get("region");
  const region = !near && regionText && /^\d{1,5}$/.test(regionText) ? regionText : null;
  const sort = get("sort");
  const date = readDate(get, today);
  return {
    q,
    kinds: tidyKinds(kinds, date),
    region,
    near,
    date,
    free: get("free") === "1",
    sort: sort === "starting" || sort === "name" ? sort : sort === "near" && near ? "near" : "ending",
  };
}

/** 다섯 종류를 다 고른 것은 고르지 않은 것과 같다. 날짜가 있으면 다르다(고르지 않으면 축제·행사·전시만 찾는다). */
export function tidyKinds(kinds: Kind[], date: DateCond): Kind[] {
  return kinds.length === KINDS.length && date.mode === "any" ? [] : KINDS.filter((kind) => kinds.includes(kind));
}

function readDate(get: Get, today: string): DateCond {
  const when = get("when");
  if (when === "today" || when === "weekend" || when === "month") return dateFor(when, today);
  const from = get("from");
  const to = get("to") ?? from;
  // 끝난 기간은 볼 것이 없다(끝난 행사는 목록에 내지 않는다).
  if (!isDate(from) || !isDate(to) || from > to || to < today) return { mode: "any" };
  for (const mode of ["today", "weekend", "month"] as const) {
    const named = dateFor(mode, today);
    if (named.mode !== "any" && named.from === from && named.to === to) return named;
  }
  return { mode: "custom", from, to };
}

/** 조건 → 주소의 값. 기본값은 적지 않는다. */
export function toParams(state: SearchState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.kinds.length > 0) params.set("kinds", state.kinds.join(","));
  if (state.near) params.set("near", "1");
  else if (state.region) params.set("region", state.region);
  if (state.date.mode === "custom") {
    params.set("from", state.date.from);
    params.set("to", state.date.to);
  } else if (state.date.mode !== "any") {
    params.set("when", state.date.mode);
  }
  if (state.free) params.set("free", "1");
  if (state.sort === "starting" || state.sort === "name" || (state.sort === "near" && state.near)) params.set("sort", state.sort);
  return params;
}

export function searchHref(state: SearchState): string {
  const query = toParams(state).toString();
  return query ? `/search?${query}` : "/search";
}

/** 조건 → Spring의 /api/places 조건. 내 주변의 좌표와 거리는 부르는 쪽(/api/search의 POST)이 더한다. */
export function toPlaceQuery(state: SearchState): PlaceQuery {
  return {
    q: state.q || undefined,
    kinds: state.kinds.length > 0 ? state.kinds : state.date.mode === "any" ? undefined : DATED_KINDS,
    region: state.near ? undefined : (state.region ?? undefined),
    from: state.date.mode === "any" ? undefined : state.date.from,
    to: state.date.mode === "any" ? undefined : state.date.to,
    free: state.free,
    sort: state.sort,
  };
}

/** 날짜 버튼의 이름. */
export function dateLabel(date: DateCond): string | null {
  switch (date.mode) {
    case "any":
      return null;
    case "today":
      return "오늘";
    case "weekend":
      return "이번 주말";
    case "month":
      return "이번 달";
    case "custom":
      return dateRange(date.from, date.to);
  }
}
