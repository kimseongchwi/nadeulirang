import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callAdmin, callApi, cookieOptions, goTo, isFromApp, SESSION_COOKIE, STATE_COOKIE } from "@/lib/admin";

type LoginResult = { token: string; maxAgeSeconds: number; admin: boolean };

/*
 * 카카오가 로그인을 마친 브라우저를 돌려보내는 주소(카카오 개발자 사이트에 등록한 리다이렉트 URI). 앱과 관리 화면이 함께 쓴다.
 * 흐름: state가 우리가 준 값인지 본다 → code를 Spring에 넘긴다 → 로그인 표를 쿠키에 둔다
 *       → 앱에서 왔으면 홈으로(login=1을 보고 북마크를 맞춘다, components/SavedSync.tsx), 관리 화면에서 왔으면 관리자는 대시보드로, 아니면 거절 화면으로 간다.
 */
export async function GET(request: NextRequest) {
  const jar = await cookies();
  const params = request.nextUrl.searchParams;
  const expected = jar.get(STATE_COOKIE)?.value;
  jar.set(STATE_COOKIE, "", cookieOptions(request, 0));
  const app = isFromApp(expected ?? params.get("state"));
  const fail = (error: string) => goTo(`${app ? "/more/login" : "/admin/login"}?error=${error}`);

  if (!expected || params.get("state") !== expected) return fail("expired");
  if (params.get("error") === "access_denied") return fail("cancel");
  const code = params.get("code");
  if (!code) return fail("kakao");

  const res = await callAdmin("/login/finish", {
    method: "POST",
    body: JSON.stringify({ code, userAgent: request.headers.get("user-agent"), forAdmin: !app }),
  });
  if (!res?.ok) return fail(res?.status === 502 ? "kakao" : "server");

  const result = (await res.json()) as LoginResult;
  // 이 브라우저의 앞 로그인은 끝낸다. 두면 쓰지 않는 기기로 14일 동안 남는다.
  const before = jar.get(SESSION_COOKIE)?.value;
  if (before) await callApi("/me/logout", { method: "POST" }, before);
  jar.set(SESSION_COOKIE, result.token, cookieOptions(request, result.maxAgeSeconds));
  return goTo(app ? "/?login=1" : result.admin ? "/admin" : "/admin/denied");
}
