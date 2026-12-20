"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Card } from "@/lib/api";
import { readSaved, refreshSaved, subscribeSaved, toggleSaved, type SavedPlace } from "@/lib/saved";
import styles from "./SaveButton.module.css";

/*
 * 저장 버튼(책갈피, 목업의 카드 오른쪽 위와 상세 위쪽 줄). 누르면 이 기기에 저장하고, 다시 누르면 뺀다(lib/saved.ts).
 *
 * 선택: 서버에서 그릴 때는 저장한 곳을 모르므로 '저장 안 함'으로 그리고, 브라우저에서 실제 값으로 바꾼다(useSyncExternalStore의 서버 값).
 *       상세(refresh)에서는 저장해 둔 값을 새로 받은 값으로 고친다.
 */

const NONE: SavedPlace[] = [];

/** 저장한 곳 목록. 서버에서 그릴 때는 null(모름)이다. */
export function useSaved(): SavedPlace[] | null {
  return useSyncExternalStore<SavedPlace[] | null>(subscribeSaved, readSaved, () => null);
}

export function SaveButton({ card, refresh = false }: { card: Card; refresh?: boolean }) {
  const saved = (useSaved() ?? NONE).some((item) => item.card.id === card.id);

  useEffect(() => {
    if (refresh) refreshSaved(card);
  }, [refresh, card]);

  return (
    <button
      type="button"
      aria-label="저장"
      aria-pressed={saved}
      title={saved ? "저장에서 빼기" : "저장하기"}
      className={saved ? styles.saved : styles.button}
      onClick={() => toggleSaved(card)}
    >
      <svg
        width="24"
        height="24"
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
