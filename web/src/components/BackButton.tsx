"use client";

import { useRouter } from "next/navigation";
import styles from "./BackButton.module.css";

/*
 * 위쪽의 '뒤로'. 앞 화면에서 들어왔으면 보던 자리로 돌아가고, 링크로 바로 들어왔으면(돌아갈 곳이 없으면) fallback(기본은 홈)으로 간다.
 * 선택: 브라우저의 방문 기록은 브라우저에서만 알 수 있어 이 버튼만 클라이언트 컴포넌트다.
 */
/** round: 사진 위에 올리는 둥근 버튼(목업 최종판 상세). */
export function BackButton({ fallback = "/", round = false }: { fallback?: string; round?: boolean }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="뒤로"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
      className={round ? `${styles.back} ${styles.round}` : styles.back}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );
}
