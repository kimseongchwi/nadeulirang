"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore, useTransition } from "react";
import { FAILED, OFFLINE, StatusCard, statusButton } from "./StatusCard";

/*
 * 받지 못했을 때의 상태 카드와 '다시 시도'(목업 '상태 모음'의 인터넷 끊김·오류).
 *
 * 문제: 서버가 Spring 서버에서 받지 못한 것인지, 이 기기의 인터넷이 끊긴 것인지는 브라우저에서만 알 수 있다.
 * 흐름: 브라우저가 연결돼 있는지(navigator.onLine)를 보고 두 문장 가운데 하나를 고른다.
 *       '다시 시도'는 서버가 그린 화면이면 router.refresh()로 이 주소를 다시 그리게 하고, 부르는 쪽이 onRetry를 주면 그것을 한다.
 * 선택: 서버에서 그릴 때는 연결돼 있다고 보고 그린다(useSyncExternalStore의 서버 값). 끊긴 기기에서는 브라우저가 곧 바꾼다.
 */

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** 이 기기가 인터넷에 연결돼 있는가. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

export function LoadFailed({ onRetry }: { onRetry?: () => void }) {
  const online = useOnline();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <StatusCard {...(online ? FAILED : OFFLINE)}>
      <button
        type="button"
        className={statusButton}
        disabled={pending}
        onClick={() => (onRetry ? onRetry() : startTransition(() => router.refresh()))}
      >
        {pending ? "다시 불러오는 중" : "다시 시도"}
      </button>
    </StatusCard>
  );
}
