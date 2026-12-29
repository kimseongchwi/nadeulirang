"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Card } from "@/lib/api";
import { readSaved, refreshSaved, subscribeSaved, toggleSaved, type SavedPlace } from "@/lib/saved";
import { showToast } from "./Toast";
import styles from "./SaveButton.module.css";

/*
 * 저장 버튼(책갈피, 목업의 카드 오른쪽 위와 상세 위쪽 줄). 누르면 이 기기에 저장하고, 다시 누르면 뺀다(lib/saved.ts). 로그인했으면 계정에도 맞춘다(lib/saved-sync.ts).
 * 어느 화면에서든 '북마크했어요 · 보기', 빼면 '북마크를 해제했어요 · 되돌리기' 알림을 띄운다(Toast).
 *
 * 선택: 서버에서 그릴 때는 저장한 곳을 모르므로 '저장 안 함'으로 그리고, 브라우저에서 실제 값으로 바꾼다(useSyncExternalStore의 서버 값).
 *       상세(refresh)에서는 저장해 둔 값을 새로 받은 값으로 고친다.
 */

const NONE: SavedPlace[] = [];

/** 저장한 곳 목록. 서버에서 그릴 때는 null(모름)이다. */
export function useSaved(): SavedPlace[] | null {
  return useSyncExternalStore<SavedPlace[] | null>(subscribeSaved, readSaved, () => null);
}

type Props = {
  card: Card;
  /** 상세: 열 때 저장해 둔 값을 새 값으로 고친다. */
  refresh?: boolean;
  /** 사진 위에 올리는 둥근 버튼. tile은 홈 가로 카드(32px), hero는 상세 사진 위(40px, 그림자). */
  floating?: false | "tile" | "hero";
};

export function SaveButton({ card, refresh = false, floating = false }: Props) {
  const saved = (useSaved() ?? NONE).some((item) => item.card.id === card.id);

  useEffect(() => {
    if (refresh) refreshSaved(card);
  }, [refresh, card]);

  return (
    <button
      type="button"
      aria-label="북마크"
      aria-pressed={saved}
      title={saved ? "북마크 해제" : "북마크"}
      className={`${saved ? styles.saved : styles.button}${floating ? ` ${styles[floating]}` : ""}`}
      onClick={() => {
        const undo = toggleSaved(card);
        if (undo) showToast("북마크를 해제했어요", { undo });
        else showToast("북마크했어요", { link: { href: "/saved", label: "보기" } });
      }}
    >
      <svg
        width={floating === "tile" ? 18 : floating === "hero" ? 20 : 24}
        height={floating === "tile" ? 18 : floating === "hero" ? 20 : 24}
        viewBox="0 0 24 24"
        fill={saved ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 4h12v17l-6-4-6 4z" />
      </svg>
    </button>
  );
}
