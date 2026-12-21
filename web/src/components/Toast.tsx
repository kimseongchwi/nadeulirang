"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "./Toast.module.css";

/*
 * 화면 아래에 잠깐(2초) 뜨는 알림(목업 최종판 상세의 '주소를 복사했어요', '링크를 복사했어요', '북마크했어요 · 보기').
 *
 * 흐름: 어디서든 showToast()를 부르면 창(window)에 이벤트를 보내고, 화면에 하나 둔 <Toaster />가 받아 보여 준다.
 * 선택: 알림을 띄우는 버튼(주소 복사·공유·북마크)이 서로 다른 부품이라, 상태를 위로 올리지 않고 이벤트로 잇는다.
 *       새 알림이 오면 앞의 것을 바로 바꾼다. 화면 읽기 프로그램에도 들리게 role="status"로 둔다.
 */

const EVENT = "nadeulirang:toast";

type Toast = { text: string; link?: { href: string; label: string } };

export function showToast(text: string, link?: Toast["link"]) {
  window.dispatchEvent(new CustomEvent<Toast>(EVENT, { detail: { text, link } }));
}

export function Toaster() {
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<Toast>).detail;
      if (timer.current) clearTimeout(timer.current);
      setToast({ ...detail, key: Date.now() });
      timer.current = setTimeout(() => setToast(null), 2000);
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
        <div key={toast.key} className={toast.link ? styles.withLink : styles.toast}>
          <span>{toast.text}</span>
          {toast.link && (
            <Link href={toast.link.href} className={styles.link}>
              {toast.link.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
