"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "./Toast.module.css";

/*
 * 화면 아래에 잠깐(2초) 뜨는 알림(목업 최종판 상세의 '주소를 복사했어요', '링크를 복사했어요', '북마크했어요 · 보기',
 * '북마크를 해제했어요 · 되돌리기').
 *
 * 흐름: 어디서든 showToast()를 부르면 창(window)에 이벤트를 보내고, 바탕(app/layout.tsx)에 하나 둔 <Toaster />가 받아 보여 준다.
 * 선택: 알림을 띄우는 버튼(주소 복사·공유·북마크)이 서로 다른 부품이라, 상태를 위로 올리지 않고 이벤트로 잇는다.
 *       되돌리기는 읽고 누를 시간이 있어야 해서 5초 동안 두고, 남은 시간을 숫자와 줄어드는 고리로 보인다. 누르면 알림은 바로 사라진다.
 *       북마크 버튼은 여러 화면에 있어 화면마다 두지 않고 바탕에 하나만 둔다. 그래서 다른 화면으로 가도 남은 시간 동안 되돌릴 수 있다.
 *       새 알림이 오면 앞의 것을 바로 바꾼다. 화면 읽기 프로그램에도 들리게 role="status"로 둔다.
 */

const EVENT = "nadeulirang:toast";

/** 되돌리기를 누를 수 있는 시간(초). */
const UNDO_SECONDS = 5;

type Toast = { text: string; link?: { href: string; label: string }; undo?: () => void };

export function showToast(text: string, more: Omit<Toast, "text"> = {}) {
  window.dispatchEvent(new CustomEvent<Toast>(EVENT, { detail: { text, ...more } }));
}

export function Toaster() {
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<Toast>).detail;
      if (timer.current) clearTimeout(timer.current);
      setToast({ ...detail, key: Date.now() });
      timer.current = setTimeout(() => setToast(null), detail.undo ? UNDO_SECONDS * 1000 : 2000);
    };
    window.addEventListener(EVENT, listener);
    return () => {
      window.removeEventListener(EVENT, listener);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <div className={styles.slot} role="status" aria-live="polite">
      {toast && (
        <div key={toast.key} className={toast.link || toast.undo ? styles.withLink : styles.toast}>
          <span>{toast.text}</span>
          {toast.link && (
            <Link href={toast.link.href} className={styles.link} onClick={() => setToast(null)}>
              {toast.link.label}
            </Link>
          )}
          {toast.undo && (
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              되돌리기
              <Countdown />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** 되돌리기의 남은 시간. 1초마다 읽어 주면 시끄러우므로 화면 읽기 프로그램에는 숨긴다. */
function Countdown() {
  const [left, setLeft] = useState(UNDO_SECONDS);
  useEffect(() => {
    const interval = setInterval(() => setLeft((value) => Math.max(1, value - 1)), 1000);
    return () => clearInterval(interval);
  }, []);
  return (
    <span className={styles.countdown} aria-hidden="true">
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="14" cy="14" r="12" opacity="0.25" />
        <circle className={styles.ring} style={{ animationDuration: `${UNDO_SECONDS}s` }} cx="14" cy="14" r="12" pathLength="1" strokeLinecap="round" />
      </svg>
      <span>{left}</span>
    </span>
  );
}
