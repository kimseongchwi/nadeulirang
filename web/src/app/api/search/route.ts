import type { NextRequest } from "next/server";
import { fetchPlaces } from "@/lib/api";
import { seoulToday } from "@/lib/dates";
import { readSearch, toPlaceQuery } from "@/lib/search";

/*
 * 찾기 화면이 브라우저에서 부르는 통로. 두 가지에 쓴다.
 *   - 무한 스크롤: 목록 끝에 닿으면 다음 쪽(offset)을 받는다.
 *   - 조건 시트의 '결과 N곳 보기': 고르는 동안 곳 수만 받는다(limit=1).
 *
 * 흐름: 브라우저 → /api/search?{찾기 주소와 같은 값}&offset=…&limit=… → Next.js 서버가 조건을 읽어 Spring의 /api/places를 부른다.
 * 선택: 조건은 찾기 화면의 주소와 같은 모양으로 받고, 읽는 규칙(readSearch)도 화면과 같은 것을 쓴다.
 *       그래야 화면의 첫 쪽과 이어 받는 쪽, 시트의 숫자와 누른 뒤의 결과가 어긋나지 않는다.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const offset = Number(params.get("offset") ?? "0");
  const limit = Number(params.get("limit") ?? "20");
  if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 50) {
    return Response.json({ error: "offset은 0 이상, limit는 1~50" }, { status: 400 });
  }
  const state = readSearch((key) => params.get(key) ?? undefined, seoulToday());
  const page = await fetchPlaces({ ...toPlaceQuery(state), offset, limit });
  if (!page) return Response.json({ error: "목록을 불러오지 못함" }, { status: 502 });
  return Response.json(page);
}
