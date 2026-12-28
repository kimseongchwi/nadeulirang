import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callAdmin, goTo, SESSION_COOKIE } from "@/lib/admin";

/* 공고에 하는 일(숨기기·노출로 변경·삭제·재수집). 할 수 있는지는 Spring이 정하고, 끝나면 보던 화면으로 결과를 달아 돌려보낸다. */
export async function POST(request: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return goTo("/admin/login");
  const form = await request.formData();
  const action = String(form.get("do"));
  const ids = [...new Set(form.getAll("id").map(String))].filter((id) => /^\d{1,15}$/.test(id)).map(Number);
  // 우리 관리자 화면으로만 돌려보낸다.
  const wanted = String(form.get("back"));
  const back = /^\/admin\/[\w/]*$/.test(wanted) ? wanted : "/admin/places";
  if (ids.length === 0) return goTo(`${back}?done=fail`);

  let res: Response | null;
  if (action === "recollect") {
    // 원천에 1초 간격으로 네 번까지 묻는다.
    res = await callAdmin(`/places/${ids[0]}/recollect`, { method: "POST", signal: AbortSignal.timeout(90_000) }, token);
  } else if (action === "delete") {
    res = await callAdmin("/places/delete", { method: "POST", body: JSON.stringify({ ids }) }, token);
  } else if (action === "hide" || action === "show") {
    res = await callAdmin("/places/visibility", { method: "POST", body: JSON.stringify({ ids, hidden: action === "hide" }) }, token);
  } else {
    return goTo(`${back}?done=fail`);
  }
  if (res?.status === 401) return goTo("/admin/login");
  if (action === "recollect" && res?.status === 409) return goTo(`${back}?done=busy`);
  if (!res?.ok) return goTo(`${back}?done=fail`);
  if (action === "recollect") return goTo(`${back}?done=recollect`);
  const { count } = (await res.json()) as { count: number };
  return goTo(count ? `${back}?done=${action}&n=${count}` : `${back}?done=fail`);
}
