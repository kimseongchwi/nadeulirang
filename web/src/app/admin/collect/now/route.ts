import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callAdmin, SESSION_COOKIE } from "@/lib/admin";

/*
 * 수집 관리의 '수집 시작' 카드(CollectNow)가 부른다. GET은 진행, POST는 시작과 중지다. 상태 코드는 Spring이 준 것을 그대로 넘긴다.
 * 쿠키가 sameSite=lax라 다른 사이트가 보낸 POST에는 실리지 않는다.
 */
const NONE = { headers: { "Cache-Control": "no-store" } };

export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return new Response(null, { status: 401 });
  const res = await callAdmin("/collect/now", {}, token);
  return res?.ok ? Response.json(await res.json(), NONE) : new Response(null, { status: res?.status ?? 503 });
}

export async function POST(request: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return new Response(null, { status: 401 });
  const body = (await request.json().catch(() => null)) as { stop?: boolean; sources?: unknown; details?: unknown } | null;
  const res = body?.stop
    ? await callAdmin("/collect/stop", { method: "POST" }, token)
    : await callAdmin("/collect/start", { method: "POST", body: JSON.stringify({ sources: body?.sources, details: body?.details }) }, token);
  return new Response(null, { status: res?.ok ? 204 : (res?.status ?? 503) });
}
