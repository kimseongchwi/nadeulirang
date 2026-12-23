"use client";

import { useLayoutEffect } from "react";

/*
 * 상세의 아래 막대가 보이는 동안 화면 아래를 그 높이만큼 더 비운다(globals.css의 html[data-detail-bar]).
 * 이름은 탭을 숨기던 때의 것이다. 2026-12-23부터 막대는 하단 탭 위에 붙고 탭은 그대로 보인다.
 *
 * 문제: Next.js 16(Cache Components)은 떠난 화면을 지우지 않고 숨겨 둔다(React Activity, display: none).
 *       예전에는 CSS `body:has([data-detail-bar])`로 막대가 있는지 보았는데, 숨겨 둔 상세의 막대까지 찾아
 *       검색·홈으로 돌아와도 하단 탭이 사라졌다.
 * 흐름: 이 부품이 보이면 <html data-detail-bar>를 붙이고, 숨겨지거나 사라지면 React가 정리 함수를 불러 뗀다.
 * 선택: 상세에서 근처 곳으로 들어가면 두 상세의 붙이기·떼기 순서가 엇갈릴 수 있어, 보이는 막대 수를 세어 0이 될 때만 뗀다.
 *       그리기 전에 붙이도록 useLayoutEffect를 쓴다(탭이 잠깐 보였다 사라지지 않게).
 */

let shown = 0;

export function HideTabBar() {
  useLayoutEffect(() => {
    shown += 1;
    document.documentElement.dataset.detailBar = "";
    return () => {
      shown -= 1;
      if (shown === 0) delete document.documentElement.dataset.detailBar;
    };
  }, []);
  return null;
}
