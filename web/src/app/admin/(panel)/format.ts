import type { Kind } from "@/lib/api";

/* 관리자 화면의 값 모양과 이름표. 시각은 모두 서울 시각이다. */

export type Source = "TOURAPI" | "FESTIVAL_STD" | "KCISA_EXHIBITION" | "CULTURE_INFO" | "MUSEUM_STD";

export const SOURCES: Record<Source, { name: string; short: string }> = {
  TOURAPI: { name: "한국관광공사", short: "관광공사" },
  FESTIVAL_STD: { name: "축제 표준데이터", short: "축제" },
  KCISA_EXHIBITION: { name: "전시정보", short: "전시" },
  CULTURE_INFO: { name: "문화정보(제공 중단)", short: "문화정보" },
  MUSEUM_STD: { name: "박물관 표준데이터", short: "박물관" },
};

export const KINDS: Record<Kind, string> = {
  FESTIVAL: "축제",
  EVENT: "행사",
  EXHIBITION: "전시",
  MUSEUM: "박물관",
  CULTURAL_SITE: "문화관광지",
};

export const n = (value: number) => value.toLocaleString("ko-KR");

const SEOUL = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** "26.12.28 03:10" */
export function time(iso: string | null): string {
  if (!iso) return "-";
  const part = Object.fromEntries(SEOUL.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]));
  return `${part.year}.${part.month}.${part.day} ${part.hour}:${part.minute}`;
}

/** "2026-12-24"(뒤에 시각이 있어도 됨) → "26.12.24". 원천의 날짜는 이미 서울 날짜라 시간대를 바꾸지 않는다. */
export const date = (iso: string | null) => (iso ? iso.slice(2, 10).replaceAll("-", ".") : null);

export function period(start: string | null, end: string | null): string | null {
  return start || end ? `${date(start) ?? "?"} ~ ${date(end) ?? "?"}` : null;
}

/** 걸린 시간. 호출 기록의 처음과 끝 사이다. */
export function duration(from: string, to: string): string {
  const minutes = Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
  return minutes < 1 ? "1분 미만" : `${minutes}분`;
}

/** 끝난 날부터 며칠 지났는지. */
export function daysSince(end: string): number {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  return Math.round((Date.parse(today) - Date.parse(end)) / 86_400_000);
}

/** 주소의 조건을 바꾼 링크. 빈 값은 뺀다. */
export function link(path: string, params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) if (value) query.set(name, String(value));
  return query.size ? `${path}?${query}` : path;
}

export type Params = Record<string, string | string[] | undefined>;

/** 주소의 조건 하나. 여러 번 적었으면 첫 값만 본다. */
export const one = (params: Params, name: string) => {
  const value = params[name];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
};

export const pageOf = (params: Params) => Math.max(1, Number.parseInt(one(params, "page"), 10) || 1);
