"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { daysBetween, isLongRun } from "@/lib/dates";
import { useSaved } from "./SaveButton";
import styles from "./SoonNotice.module.css";

/*
 * 홈의 북마크 마감 알림 한 줄(새 시안): 북마크한 곳 가운데 일주일 안에 끝나는 것이 있으면 가장 먼저 끝나는 곳을 알린다.
 *
 * 선택: 푸시 알림이 아니라 홈을 열 때만 보인다. 서버에 묻지 않고 이 기기에 저장해 둔 값으로 센다.
 *       닫으면 그날은 다시 보이지 않는다. 닫은 날짜만 이 기기(localStorage 'soonHidden')에 둔다.
 */

const KEY = "soonHidden";
const EVENT = "nadeulirang:soon-hidden";

function subscribe(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

function readHidden(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function SoonNotice({ today }: { today: string }) {
  const saved = useSaved();
  const hidden = useSyncExternalStore(subscribe, readHidden, () => null);
  if (!saved || hidden === today) return null;
  const soon = saved
    .map((item) => item.card)
    .filter((card) => card.period !== "PERMANENT" && !card.scheduleConflict && card.endDate !== null && !isLongRun(card.startDate, card.endDate))
    .map((card) => ({ card, left: daysBetween(today, card.endDate as string) }))
    .filter((item) => item.left >= 0 && item.left <= 7)
    .sort((a, b) => a.left - b.left);
  if (soon.length === 0) return null;
  const { card, left } = soon[0];
  return (
    <div className={styles.notice}>
      <Link href="/saved" className={styles.link}>
        <svg className={styles.mark} width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 3h12v18l-6-4-6 4z" />
        </svg>
        <span className={styles.text}>
          북마크한 <b>{card.title ?? "곳"}</b>
          {left === 0 ? " · 오늘 끝나요" : ` · ${left}일 뒤에 끝나요`}
          {soon.length > 1 && ` (외 ${soon.length - 1}곳)`}
        </span>
      </Link>
      <button
        type="button"
        className={styles.close}
        aria-label="오늘은 그만 보기"
        onClick={() => {
          try {
            window.localStorage.setItem(KEY, today);
          } catch {
            // 저장하지 못하면 이번 화면에서만 닫힌다.
          }
          window.dispatchEvent(new Event(EVENT));
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
