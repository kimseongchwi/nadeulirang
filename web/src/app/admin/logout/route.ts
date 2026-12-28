import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callApi, cookieOptions, goTo, SESSION_COOKIE } from "@/lib/admin";

/* 로그아웃. 쿠키만 지우지 않고 서버의 로그인 기록도 지워, 그 표로는 다시 들어올 수 없게 한다. 앱의 내 정보에서 눌렀으면 더보기로 돌아간다. */
export async function POST(request: NextRequest) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await callApi("/me/logout", { method: "POST" }, token);
  jar.set(SESSION_COOKIE, "", cookieOptions(request, 0));
  return goTo(request.nextUrl.searchParams.get("from") === "app" ? "/more" : "/admin/login");
}
