import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callApi, cookieOptions, SESSION_COOKIE } from "@/lib/admin";

/* 회원 탈퇴. 내 정보 화면이 확인 창에서 부른다. 관리자면 Spring이 409로 막는다. */
export async function POST(request: NextRequest) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const res = token ? await callApi("/me/withdraw", { method: "POST" }, token) : null;
  const status = token ? (res?.status ?? 503) : 401;
  if (res?.ok || status === 401) jar.set(SESSION_COOKIE, "", cookieOptions(request, 0));
  return new Response(null, { status: res?.ok ? 204 : status });
}
