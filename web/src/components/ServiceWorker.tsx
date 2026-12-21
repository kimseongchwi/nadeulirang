"use client";

import { useEffect } from "react";

/*
 * 서비스 워커(public/sw.js)를 등록한다. 화면에는 아무것도 그리지 않는다.
 *
 * 선택: 개발 서버(npm run dev)에서는 등록하지 않는다. 담아 둔 워커가 고친 화면을 가로채 헷갈리게 할 수 있어서다
 *       (Next.js 안내도 끊김 동작은 next build && next start로 확인하라고 한다).
 *       updateViaCache: "none"은 sw.js를 브라우저 캐시 없이 늘 새로 확인하게 한다(Next.js 16 안내 'Progressive Web Apps').
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // 등록하지 못해도 앱은 그대로 쓸 수 있다(끊김 화면만 브라우저 것이 나온다).
    });
  }, []);
  return null;
}
