"use client";

import { useEffect } from "react";
import { markLoginDevice } from "@/lib/login-device";
import { subscribeChanges } from "@/lib/saved";
import { syncIfLoggedIn, syncSaved } from "@/lib/saved-sync";
import { showToast } from "./Toast";

/*
 * 북마크를 계정과 맞추는 때를 정한다(바탕에 하나): 화면을 열 때, 다른 앱에 갔다 돌아올 때, 인터넷이 다시 이어질 때, 북마크를 바꿨을 때.
 * 로그인하고 돌아온 홈(/?login=1)이면 로그인한 기기로 표시하고 알림을 띄운다. 새로 고쳐도 다시 뜨지 않게 주소에서 지운다.
 */
export function SavedSync() {
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("login") === "1") {
      url.searchParams.delete("login");
      history.replaceState(null, "", url.pathname + url.search);
      markLoginDevice(true);
      syncSaved().then((result) => {
        if (result === "ok") showToast("로그인했어요. 북마크가 연동돼요", { link: { href: "/saved", label: "보기" } });
        else if (result === "error") showToast("로그인했어요. 북마크는 잠시 뒤 연동돼요");
      });
    } else {
      syncIfLoggedIn();
    }
    const onShow = () => document.visibilityState === "visible" && syncIfLoggedIn();
    const stop = subscribeChanges(syncIfLoggedIn);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", syncIfLoggedIn);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("online", syncIfLoggedIn);
    };
  }, []);
  return null;
}
