import type { Page } from "./api";

/*
 * 목록 한 쪽을 받는 길(브라우저). 내 주변이면 좌표를 요청 본문에 싣는다.
 *
 * 문제: 좌표를 주소(?near=…)에 두면 방문 기록, 공유한 링크, 서버의 요청 기록에 위치가 남는다.
 * 흐름: 내 주변이 아니면 GET /api/search?{조건}&offset&limit
 *       내 주변이면 POST /api/search {query: 조건, near: "위도,경도", offset, limit} → Next.js 서버가 Spring에 30km 안만 묻는다.
 * 선택: 조건(query)은 찾기 주소와 같은 모양이라 화면·통로가 같은 규칙(readSearch)으로 읽는다.
 */

/** '내 주변'의 거리(m). 목업 '홈 내 주변'의 '30km 안'. */
export const NEAR_RADIUS = 30_000;

/** 브라우저가 보내는 뭉갠 좌표 모양. 소수 셋째 자리(약 100m)까지만 받는다. */
export const NEAR_PATTERN = /^\d{2}\.\d{1,3},\d{3}\.\d{1,3}$/;

export async function fetchPage(
  query: string,
  offset: number,
  limit: number,
  near: string | null,
  signal?: AbortSignal,
): Promise<Page> {
  const res = near
    ? await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, near, offset, limit }),
        signal,
      })
    : await fetch(`/api/search?${query}${query ? "&" : ""}offset=${offset}&limit=${limit}`, { signal });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as Page;
}
