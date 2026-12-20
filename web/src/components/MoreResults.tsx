"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Card, Page } from "@/lib/api";
import { PlaceCard, PlaceCardSkeleton } from "./PlaceCard";
import styles from "./MoreResults.module.css";

/*
 * 찾기 결과의 나머지 쪽을 무한 스크롤로 이어 붙인다(2026-11-27 결정: 페이지 번호 대신 무한 스크롤, 그동안 카드 모양 자리).
 *
 * 흐름: 첫 쪽은 서버가 그려 보낸다 → 목록 끝의 표식이 화면에 가까워지면 /api/search?{조건}&offset=… 를 부른다
 *       → 받은 카드를 아래에 붙인다 → 다음 쪽이 없을 때까지 되풀이한다.
 * 선택: 표식이 보이기 조금 전(아래 600px)부터 부른다. 실패하면 저절로 다시 부르지 않고 '다시 시도' 버튼을 둔다.
 *       조건이 바뀌면 부모가 이 부품을 새로 그려(key) 붙여 둔 카드를 버린다.
 */

type Props = { query: string; nextOffset: number; today: string; firstIds: number[] };

export function MoreResults({ query, nextOffset, today, firstIds }: Props) {
  const [cards, setCards] = useState<Card[]>([]);
  const [next, setNext] = useState<number | null>(nextOffset);
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");
  const sentinel = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    if (next === null || status === "loading") return;
    setStatus("loading");
    fetch(`/api/search?${query}${query ? "&" : ""}offset=${next}&limit=20`)
      .then((res) => (res.ok ? (res.json() as Promise<Page>) : Promise.reject(new Error(String(res.status)))))
      .then((page) => {
        // 그사이 목록이 바뀌어 겹친 카드는 한 번만 보여 준다.
        setCards((shown) => [...shown, ...page.items.filter((card) => !firstIds.includes(card.id) && !shown.some((s) => s.id === card.id))]);
        setNext(page.nextOffset);
        setStatus("idle");
      })
      .catch(() => setStatus("failed"));
  }, [query, next, status, firstIds]);

  useEffect(() => {
    const target = sentinel.current;
    if (!target || next === null || status !== "idle") return;
    const observer = new IntersectionObserver((entries) => entries[0]?.isIntersecting && load(), {
      rootMargin: "0px 0px 600px 0px",
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [load, next, status]);

  return (
    <>
      {cards.map((card) => (
        <PlaceCard key={card.id} card={card} today={today} />
      ))}
      {status === "loading" && (
        <div aria-busy="true" className={styles.loading}>
          <PlaceCardSkeleton />
          <PlaceCardSkeleton />
        </div>
      )}
      {status === "failed" && (
        <div className={styles.failed} role="status">
          <p>목록을 더 불러오지 못했어요.</p>
          <button type="button" className={styles.retry} onClick={load}>
            다시 시도
          </button>
        </div>
      )}
      <div ref={sentinel} aria-hidden="true" />
    </>
  );
}
