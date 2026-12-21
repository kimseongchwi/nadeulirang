"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./TileRow.module.css";

/*
 * 홈 첫 구간의 가로 카드 줄(목업 최종판 '홈'). 화면 끝까지 넘기고, 다음 카드가 조금 보이게 한다.
 *
 * 문제: 휴대폰은 손가락으로 넘기지만, PC 마우스로는 가로로 넘길 방법이 없다(스크롤 막대를 숨겼다).
 * 흐름: 마우스로 끌면 줄을 옮기고, 끈 뒤의 클릭은 카드로 가지 않게 막는다.
 *       마우스가 있는 기기에서는 양옆에 이전·다음 화살표를 보이고, 누르면 카드 한 장만큼 옮긴다. 끝에 닿으면 그쪽 화살표를 숨긴다.
 * 선택: 세로 휠을 가로로 바꾸지 않는다(화면 전체 스크롤을 빼앗게 된다). 터치는 브라우저의 기본 넘기기를 그대로 쓴다.
 */
export function TileRow({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [ends, setEnds] = useState({ start: true, end: false });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () =>
      setEnds({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  function step(direction: 1 | -1) {
    const el = row.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    el.scrollBy({ left: direction * (card.offsetWidth + 12), behavior: "smooth" });
  }

  return (
    <div className={styles.wrap}>
      <div
        ref={row}
        className={styles.row}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse" || event.button !== 0) return;
          drag.current = { x: event.clientX, left: row.current?.scrollLeft ?? 0, moved: false };
        }}
        onPointerMove={(event) => {
          const state = drag.current;
          const el = row.current;
          if (!state || !el) return;
          const dx = event.clientX - state.x;
          if (!state.moved && Math.abs(dx) > 5) {
            state.moved = true;
            el.setPointerCapture(event.pointerId);
            el.dataset.dragging = "true";
          }
          if (state.moved) el.scrollLeft = state.left - dx;
        }}
        onPointerUp={(event) => {
          const el = row.current;
          if (el?.dataset.dragging) {
            delete el.dataset.dragging;
            el.releasePointerCapture(event.pointerId);
            // 끈 자리에서 가까운 카드에 다시 맞춘다.
            el.scrollBy({ left: 0, behavior: "smooth" });
          }
          // 끈 것이었으면 바로 뒤의 클릭을 막는다.
          if (drag.current?.moved) {
            el?.addEventListener("click", (e) => (e.preventDefault(), e.stopPropagation()), { capture: true, once: true });
          }
          drag.current = null;
        }}
        onDragStart={(event) => event.preventDefault()}
      >
        {children}
      </div>
      {!ends.start && (
        <button type="button" className={`${styles.arrow} ${styles.prev}`} aria-label="이전 카드" onClick={() => step(-1)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      {!ends.end && (
        <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label="다음 카드" onClick={() => step(1)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      )}
    </div>
  );
}
