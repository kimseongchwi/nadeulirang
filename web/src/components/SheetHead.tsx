"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import sheet from "./Sheet.module.css";

/*
 * 시트의 위쪽(막대와 제목 줄). 홈의 날짜·지역 시트와 검색 조건 시트가 함께 쓴다.
 *
 * 문제: 막대는 '아래로 끌어 닫는다'는 표시인데 그림만 있고 끌리지 않았다.
 * 흐름: 막대나 제목 줄을 잡고 내리면 시트가 손을 따라 내려간다. 충분히 내렸거나 빠르게 튕기면 닫고, 아니면 제자리로 돌아간다.
 *       닫기만 하고 고르던 값은 반영하지 않는다(바깥을 누르거나 Esc로 닫을 때와 같다).
 * 선택: 끄는 자리는 위쪽만이다. 시트 안쪽은 스크롤해야 해서 끌기와 겹치지 않게 한다. 안쪽을 스크롤해도 위쪽은 붙어 있어 언제든 닫을 수 있다.
 *       누르는 순간부터 포인터를 붙잡아(setPointerCapture) 빠르게 끌어 막대를 벗어나도 놓치지 않는다. '초기화' 버튼에서 시작한 것은 끌기로 보지 않는다.
 *       움직임 줄이기를 켠 기기에서는 미끄러지는 효과 없이 바로 바뀐다.
 */

/** 이만큼(px) 내리면 닫는다. */
const CLOSE_DISTANCE = 100;
/** 이보다 빠르게(px/ms) 내리면 조금만 내려도 닫는다. */
const CLOSE_SPEED = 0.5;

type Drag = { id: number; startY: number; lastY: number; lastTime: number; speed: number; moved: boolean };

export function SheetHead({ title, children }: { title: string; children?: ReactNode }) {
  const drag = useRef<Drag | null>(null);

  function move(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    const dialog = event.currentTarget.closest("dialog");
    if (!state || state.id !== event.pointerId || !dialog) return;
    if (!state.moved) {
      if (Math.abs(event.clientY - state.startY) <= 5) return;
      state.moved = true;
    }
    const elapsed = event.timeStamp - state.lastTime;
    if (elapsed > 0) state.speed = (event.clientY - state.lastY) / elapsed;
    state.lastY = event.clientY;
    state.lastTime = event.timeStamp;
    dialog.style.transform = `translateY(${Math.max(0, event.clientY - state.startY)}px)`;
  }

  function end(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const state = drag.current;
    const dialog = event.currentTarget.closest("dialog");
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    if (!state.moved || !dialog) return;
    const distance = event.clientY - state.startY;
    // 멈췄다가 놓은 것은 튕긴 것이 아니다.
    const flicked = state.speed > CLOSE_SPEED && event.timeStamp - state.lastTime < 100 && distance > 20;
    const closing = !cancelled && (distance > CLOSE_DISTANCE || flicked);
    const from = dialog.style.transform;
    const done = () => {
      if (closing) dialog.close();
    };
    dialog.style.transform = "";
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
    dialog.animate([{ transform: from }, { transform: closing ? "translateY(100%)" : "none" }], {
      duration: 180,
      easing: "ease-out",
    }).onfinish = done;
  }

  return (
    <div
      className={sheet.top}
      data-no-drag-scroll
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest("button")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          id: event.pointerId,
          startY: event.clientY,
          lastY: event.clientY,
          lastTime: event.timeStamp,
          speed: 0,
          moved: false,
        };
      }}
      onPointerMove={move}
      onPointerUp={(event) => end(event)}
      onPointerCancel={(event) => end(event, true)}
    >
      <div className={sheet.handle} aria-hidden="true" />
      <div className={sheet.sheetHead}>
        <h2 className={sheet.sheetTitle}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
