import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { callAdmin, goTo, SESSION_COOKIE } from "@/lib/admin";

/* 다른 기기를 로그아웃한다. */
export async function POST(request: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const form = await request.formData();
  const [id, device] = [String(form.get("id")), String(form.get("device"))];
  if (!token) return goTo("/admin/login");
  if (!/^\d+$/.test(id) || !/^\d+$/.test(device)) return goTo("/admin/users");
  const res = await callAdmin(`/users/${id}/devices/${device}/logout`, { method: "POST" }, token);
  if (res?.status === 401) return goTo("/admin/login");
  return goTo(res?.ok ? `/admin/users/${id}` : `/admin/users/${id}?error=1`);
}
