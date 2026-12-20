import type { NextRequest } from "next/server";
import { fetchPlaces } from "@/lib/api";
import { seoulToday } from "@/lib/dates";
import { NEAR_PATTERN, NEAR_RADIUS } from "@/lib/near";
import { readSearch, toPlaceQuery } from "@/lib/search";

/*
 * 찾기·홈이 브라우저에서 부르는 통로. 세 가지에 쓴다.
 *   - 무한 스크롤: 목록 끝에 닿으면 다음 쪽(offset)을 받는다.
 *   - 조건 시트의 '결과 N곳 보기': 고르는 동안 곳 수만 받는다(limit=1).
 *   - 내 주변(POST): 좌표가 있어야 하는 목록 전부(첫 쪽부터).
 *
 * 흐름: 브라우저 → /api/search?{찾기 주소와 같은 값}&offset=…&limit=… → Next.js 서버가 조건을 읽어 Spring의 /api/places를 부른다.
 *       내 주변은 POST 본문 {query, near, offset, limit}로 받는다. 좌표가 주소에 실리지 않게 하려는 것이다(lib/near.ts).
 * 선택: 조건은 찾기 화면의 주소와 같은 모양으로 받고, 읽는 규칙(readSearch)도 화면과 같은 것을 쓴다.
 *       그래야 화면의 첫 쪽과 이어 받는 쪽, 시트의 숫자와 누른 뒤의 결과가 어긋나지 않는다.
 *       받은 좌표는 Spring에 넘기기만 하고 기록하거나 응답·오류에 싣지 않는다.
 */

function readRange(offset: unknown, limit: unknown): { offset: number; limit: number } | null {
  const o = Number(offset ?? 0);
  const l = Number(limit ?? 20);
  if (!Number.isInteger(o) || o < 0 || !Number.isInteger(l) || l < 1 || l > 50) return null;
  return { offset: o, limit: l };
}

const BAD_RANGE = { error: "offset은 0 이상, limit는 1~50" };

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const range = readRange(params.get("offset") ?? undefined, params.get("limit") ?? undefined);
  if (!range) return Response.json(BAD_RANGE, { status: 400 });
  const state = readSearch((key) => params.get(key) ?? undefined, seoulToday());
  if (state.near) return Response.json({ error: "내 주변은 POST로 묻는다" }, { status: 400 });
  const page = await fetchPlaces({ ...toPlaceQuery(state), ...range });
  if (!page) return Response.json({ error: "목록을 불러오지 못함" }, { status: 502 });
  return Response.json(page);
}

export async function POST(request: NextRequest) {
  let body: { query?: unknown; near?: unknown; offset?: unknown; limit?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON 본문이어야 한다" }, { status: 400 });
  }
  const range = readRange(body.offset, body.limit);
  if (!range) return Response.json(BAD_RANGE, { status: 400 });
  if (typeof body.near !== "string" || !NEAR_PATTERN.test(body.near) || typeof body.query !== "string") {
    return Response.json({ error: "query는 찾기 조건, near는 \"위도,경도\"(소수 셋째 자리까지)" }, { status: 400 });
  }
  const params = new URLSearchParams(body.query);
  const state = readSearch((key) => params.get(key) ?? undefined, seoulToday());
  if (!state.near) return Response.json({ error: "query에 near=1이 있어야 한다" }, { status: 400 });
  const page = await fetchPlaces({ ...toPlaceQuery(state), near: body.near, within: NEAR_RADIUS, ...range });
  if (!page) return Response.json({ error: "목록을 불러오지 못함" }, { status: 502 });
  return Response.json(page);
}
