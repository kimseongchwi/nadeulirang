import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { NextRequest } from "next/server";

/*
 * 로그인이 필요한 Spring API(관리자 /api/admin/**, 본인 /api/me)를 부르는 곳. 서버에서만 쓴다.
 *
 * 흐름: 브라우저의 쿠키(HttpOnly라 화면의 스크립트는 읽지 못한다) → 여기서 꺼내 X-Admin-Session으로 넘긴다 → Spring이 맞는지 본다.
 * 선택: 들어와도 되는지는 Spring만 정한다. 웹은 401이면 로그인 화면, 403이면 거절 화면으로 보낼 뿐이라, 화면에서 확인을 빠뜨려도 데이터는 나오지 않는다.
 *       쿠키의 범위를 /admin으로 좁혀 앱 화면을 볼 때는 보내지 않는다. sameSite=lax라 다른 사이트가 보낸 로그아웃 같은 POST에는 실리지 않는다.
 */

const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8080";

/** 로그인 표. */
export const SESSION_COOKIE = "admin_session";
/** 로그인을 시작한 브라우저가 맞는지 견주는 값(카카오의 state). */
export const STATE_COOKIE = "admin_state";

/** 앱에서 시작한 로그인의 state 끝에 붙인다. 카카오에서 돌아왔을 때 앱으로 갈지 관리 화면으로 갈지 정한다. */
export const FROM_APP = ".app";
export const isFromApp = (state?: string | null) => state?.endsWith(FROM_APP) ?? false;

/** 쿠키의 공통 설정. 공개 서버는 앞의 Caddy가 https로 받으므로 그때만 secure를 붙인다(로컬은 http다). */
export function cookieOptions(request: NextRequest, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: request.headers.get("x-forwarded-proto") === "https",
    path: "/admin",
    maxAge,
  };
}

/** 우리 사이트 안의 주소로 보낸다. 프록시 뒤에서는 서버가 아는 주소가 바깥 주소와 달라 상대 주소로 적는다. */
export function goTo(path: string): Response {
  return new Response(null, { status: 303, headers: { Location: path } });
}

/** Spring의 관리자 API를 부른다. */
export const callAdmin = (path: string, init?: RequestInit, token?: string) => callApi(`/admin${path}`, init, token);

/** Spring의 API를 로그인 표와 함께 부른다. 서버가 꺼져 있거나 늦으면 null이다. */
export async function callApi(path: string, init: RequestInit = {}, token?: string): Promise<Response | null> {
  try {
    return await fetch(`${API_BASE_URL}/api${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(token ? { "X-Admin-Session": token } : {}) },
      cache: "no-store",
      // 로그인은 Spring이 카카오에 두 번 묻고 답하므로 조회보다 길게 기다린다.
      signal: init.signal ?? AbortSignal.timeout(20_000),
    });
  } catch {
    return null;
  }
}

/** 관리자 화면의 데이터. 로그인하지 않았으면 로그인 화면으로 보내고, 서버가 답하지 못하면 null이다. <Suspense> 안에서 부른다. */
export async function readAdmin<T>(path: string): Promise<T | null> {
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect("/admin/login");
  const res = await callAdmin(path, {}, token);
  if (res?.status === 401) redirect("/admin/login");
  if (res?.status === 403) redirect("/admin/denied");
  return res?.ok ? ((await res.json()) as T) : null;
}
