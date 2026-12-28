import { cookies } from "next/headers";
import { callApi, SESSION_COOKIE } from "@/lib/admin";

/*
 * 지금 이 브라우저에 로그인한 사람의 내 정보. 더보기와 내 정보 화면이 묻는다. 로그인되어 있지 않으면 me가 null이다.
 * 쿠키의 범위가 /admin이라 주소도 /admin 아래에 둔다. 서버가 답하지 못하면 503이다(로그인이 끝난 것과 구별한다).
 */
export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const res = token ? await callApi("/me", {}, token) : null;
  const me: unknown = res?.ok ? await res.json() : null;
  const unknown = Boolean(token) && !me && res?.status !== 401;
  return Response.json({ me }, { status: unknown ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
