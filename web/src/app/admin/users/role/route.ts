import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callAdmin, goTo, SESSION_COOKIE } from "@/lib/admin";

/* 사용자의 권한 바꾸기. 바꿔도 되는지는 Spring이 정한다(관리자만, 자기 것은 안 됨). */
export async function POST(request: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const form = await request.formData();
  const id = String(form.get("id"));
  if (!token) return goTo("/admin/login");
  if (!/^\d+$/.test(id)) return goTo("/admin/users");
  const res = await callAdmin(`/users/${id}/role`, { method: "POST", body: JSON.stringify({ admin: form.get("admin") === "1" }) }, token);
  if (res?.status === 401) return goTo("/admin/login");
  return goTo(res?.ok ? `/admin/users/${id}` : `/admin/users/${id}?error=1`);
}
