import type { NextRequest } from "next/server";
import { fetchPlaces } from "@/lib/api";
import { isDate } from "@/lib/dates";
import { DATED_KINDS } from "@/lib/search";

/*
 * 홈 시트의 보기 버튼에 적는 곳 수("12.19 (토) · 경남 34곳 보기", 목업 '홈 날짜·지역 시트').
 *
 * 문제: 시트에서 날짜·지역을 고르는 동안, 누르기 전에 몇 곳이 나올지 알려 줘야 한다. 고르는 일은 브라우저에서 일어난다.
 * 흐름: 브라우저 → 이 주소(/api/home-count?from=…&to=…&region=…) → Next.js 서버가 Spring의 /api/places를 limit=1로 불러 total만 돌려준다.
 * 선택: 브라우저는 Spring 서버를 직접 부르지 않는다(CLAUDE.md). 그래서 Next.js 서버에 얇은 통로를 하나 둔다.
 *       세는 범위는 홈 첫 구간과 같다(고른 날짜에 열리는 축제·행사·전시). 그래야 버튼의 숫자와 누른 뒤의 목록이 맞는다.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const from = params.get("from");
  const to = params.get("to");
  const region = params.get("region");
  if (!from || !to || !isDate(from) || !isDate(to) || from > to || (region !== null && !/^\d{1,5}$/.test(region))) {
    return Response.json({ error: "from, to는 날짜, region은 숫자 코드" }, { status: 400 });
  }
  const page = await fetchPlaces({ from, to, region: region ?? undefined, kinds: DATED_KINDS, limit: 1 });
  if (!page) return Response.json({ error: "목록을 불러오지 못함" }, { status: 502 });
  return Response.json({ total: page.total });
}
