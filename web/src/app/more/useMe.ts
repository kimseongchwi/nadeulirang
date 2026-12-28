"use client";

import { useEffect, useState } from "react";
import { markLoginDevice, readLoginDevice } from "@/lib/login-device";

export type Me = { admin: boolean; createdAt: string; lastLoginAt: string };

/*
 * 로그인한 사람의 내 정보. undefined는 아직 모름, null은 로그인하지 않음, "error"는 서버가 답하지 못함이다.
 * 화면을 열 때마다(다른 탭에 갔다 돌아올 때도) 묻는다. 로그인한 적이 없는 기기는 묻지 않는다(lib/login-device.ts).
 * always면 늘 묻는다. 방금 로그인하고 돌아온 내 정보 화면은 아직 표시가 없어서다.
 */
export function useMe(always = false): Me | null | undefined | "error" {
  const [me, setMe] = useState<Me | null | undefined | "error">(undefined);
  useEffect(() => {
    const stop = new AbortController();
    async function check() {
      let next: Me | null | "error" = null;
      if (always || readLoginDevice()) {
        try {
          const res = await fetch("/admin/me", { signal: stop.signal });
          next = res.ok ? ((await res.json()) as { me: Me | null }).me : "error";
          // 서버가 답하지 못한 것이면 표시를 그대로 둔다.
          if (next !== "error") markLoginDevice(next !== null);
        } catch {
          next = "error";
        }
      }
      if (!stop.signal.aborted) setMe(next);
    }
    check();
    const onShow = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stop.abort();
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [always]);
  return me;
}
