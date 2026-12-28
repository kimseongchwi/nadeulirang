import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callAdmin, cookieOptions, FROM_APP, goTo, STATE_COOKIE } from "@/lib/admin";

/*
 * '카카오 로그인' 버튼(앱과 관리 화면)이 부른다. 한 번 쓰는 값(state)을 만들어 쿠키에 두고 카카오로 보낸다.
 * 돌아올 때 같은 값인지 견주어, 남이 만든 로그인 주소를 누르게 하는 공격을 막는다.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const app = form.get("from") === "app";
  const state = crypto.randomUUID() + (app ? FROM_APP : "");
  const params = new URLSearchParams({ state, switchAccount: String(form.get("switch") === "1") });
  const res = await callAdmin(`/login/start?${params}`);
  if (!res?.ok) return goTo(`${app ? "/more/login" : "/admin/login"}?error=${res?.status === 503 ? "setup" : "server"}`);
  const { url } = (await res.json()) as { url: string };
  (await cookies()).set(STATE_COOKIE, state, cookieOptions(request, 600));
  return goTo(url);
}
