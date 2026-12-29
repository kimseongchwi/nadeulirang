import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callApi, SESSION_COOKIE } from "@/lib/admin";

/*
 * 로그인한 사람의 북마크 맞추기(lib/saved-sync.ts가 부른다). 본문과 답을 Spring의 /api/me/bookmarks와 그대로 주고받는다.
 * 쿠키의 범위가 /admin이라 주소도 /admin 아래에 둔다. 로그인되어 있지 않으면 401, 서버가 답하지 못하면 503이다.
 */
export async function POST(request: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return new Response(null, { status: 401 });
  const res = await callApi("/me/bookmarks", { method: "POST", body: await request.text() }, token);
  if (!res?.ok) return new Response(null, { status: res?.status ?? 503 });
  return Response.json(await res.json(), { headers: { "Cache-Control": "no-store" } });
}
