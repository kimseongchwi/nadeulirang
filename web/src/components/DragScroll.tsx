"use client";

import { useEffect } from "react";

/*
 * PC에서 화면을 마우스로 잡아 끌어 위아래로 넘긴다(휴대폰의 손가락 밀기처럼, 2026-12-24 결정).
 *
 * 문제: 휴대폰 너비의 화면인데 PC에서는 휠로만 넘길 수 있어, 휴대폰처럼 잡아 끄는 동작이 되지 않았다.
 * 흐름: 마우스를 누른 채 6px 넘게 움직이면 방향을 한 번 정한다 → 세로면 누른 자리에서 가장 가까운 스크롤 칸(시트 안이면 시트, 아니면 화면)을
 *       움직인 만큼 넘긴다 → 놓으면 끌던 속도로 조금 더 흐르다 멈춘다. 끌었으면 놓을 때의 클릭은 막는다(카드를 끌다가 상세로 들어가지 않게).
 * 선택: 가로로 끄는 것은 가로 카드 줄·사진이 따로 다룬다(TileRow·PhotoStrip). 입력칸과 시트 위쪽 막대(끌어 닫기)에서는 하지 않는다.
 *       손가락·펜은 브라우저가 알아서 넘기므로 마우스 이벤트만 본다. 휠은 그대로다.
 */
export function DragScroll() {
  useEffect(() => {
    let start: { x: number; y: number; top: number; scroller: Element } | null = null;
    let dragging = false;
    let last = { y: 0, time: 0 };
    let speed = 0;
    let frame = 0;

    const scrollerOf = (target: Element): Element | null => {
      for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
        const overflow = getComputedStyle(el).overflowY;
        if ((overflow === "auto" || overflow === "scroll") && el.scrollHeight > el.clientHeight) return el;
      }
      // 열린 창(시트) 안에서 끌 때 창 뒤의 화면이 넘어가지 않게 한다.
      if (target.closest("dialog")) return null;
      return document.scrollingElement ?? document.documentElement;
    };

    const down = (event: MouseEvent) => {
      cancelAnimationFrame(frame);
      const target = event.target as Element | null;
      if (event.button !== 0 || !target?.closest || target.closest("input, textarea, select, [contenteditable], [data-no-drag-scroll]")) return;
      // 화면 오른쪽의 스크롤 막대를 잡은 것이면 브라우저에 맡긴다(같이 움직이면 서로 반대로 당긴다).
      if (event.clientX >= document.documentElement.clientWidth) return;
      const scroller = scrollerOf(target);
      if (!scroller) return;
      start = { x: event.clientX, y: event.clientY, top: scroller.scrollTop, scroller };
      dragging = false;
    };

    const move = (event: MouseEvent) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!dragging) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        // 방향은 한 번만 정한다. 가로면 이번 끌기는 가로 줄에 맡긴다.
        if (Math.abs(dx) >= Math.abs(dy)) {
          start = null;
          return;
        }
        dragging = true;
        document.documentElement.dataset.dragScroll = "true";
        last = { y: event.clientY, time: event.timeStamp };
        speed = 0;
      }
      event.preventDefault();
      start.scroller.scrollTop = start.top - dy;
      const elapsed = event.timeStamp - last.time;
      if (elapsed > 0) speed = (last.y - event.clientY) / elapsed;
      last = { y: event.clientY, time: event.timeStamp };
    };

    const up = (event: MouseEvent) => {
      const state = start;
      start = null;
      if (!state || !dragging) return;
      dragging = false;
      delete document.documentElement.dataset.dragScroll;
      // 끌고 난 뒤의 클릭은 누른 것이 아니다.
      const block = (click: MouseEvent) => (click.preventDefault(), click.stopPropagation());
      window.addEventListener("click", block, { capture: true, once: true });
      // 놓은 자리가 누른 자리와 다른 요소면 클릭이 오지 않는다. 그때 다음 진짜 클릭을 막지 않게 바로 거둔다.
      setTimeout(() => window.removeEventListener("click", block, { capture: true }), 0);
      // 멈췄다 놓았으면 흐르지 않는다. 움직임 줄이기를 켠 기기에서도 흐르지 않는다.
      if (event.timeStamp - last.time > 80 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      // 한 프레임에 30px까지만. 아주 빠르게 튕겨도 화면 반쯤만 더 흐른다.
      let velocity = Math.max(-30, Math.min(30, speed * 16));
      const glide = () => {
        if (Math.abs(velocity) < 0.5) return;
        state.scroller.scrollTop += velocity;
        velocity *= 0.94;
        frame = requestAnimationFrame(glide);
      };
      frame = requestAnimationFrame(glide);
    };

    // 링크·그림을 끌면 브라우저가 '끌어다 놓기'를 시작해 마우스 움직임이 오지 않는다.
    const noNativeDrag = (event: DragEvent) => event.preventDefault();

    document.addEventListener("mousedown", down);
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
    document.addEventListener("dragstart", noNativeDrag);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("mousedown", down);
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.removeEventListener("dragstart", noNativeDrag);
    };
  }, []);
  return null;
}
