"use client";

import Link from "next/link";
import { seoulToday } from "@/lib/dates";
import { removeSaved, type SavedPlace } from "@/lib/saved";
import { PlaceCard, PlaceCardSkeleton } from "./PlaceCard";
import { useSaved } from "./SaveButton";
import { statusButton } from "./StatusCard";
import styles from "./SavedList.module.css";

/*
 * 저장 화면의 목록(목업 '저장'): 곧 끝나는 것, 늘 여는 곳, 끝난 것 세 구간.
 *
 * 흐름: 이 기기에 저장해 둔 카드 값(lib/saved.ts)을 읽는다 → 오늘(서울 날짜)과 견주어 구간을 나눈다 → 카드로 그린다.
 *       서버에는 묻지 않는다. 저장할 때의 값이라 바뀌었을 수 있고, 상세를 열면 새 값으로 고쳐진다.
 * 선택: 곧 끝나는 것은 끝나는 날이 빠른 순, 날짜를 모르는 것은 뒤다. 늘 여는 곳은 이름순이다.
 *       '끝난 것 지우기'는 되돌릴 수 없어서 한 번 묻는다.
 *       서버에서 그릴 때는 저장한 곳을 모르므로 카드 모양 자리를 그린다.
 */

function byEnd(a: SavedPlace, b: SavedPlace): number {
  const x = a.card.endDate ?? "9999-12-31";
  const y = b.card.endDate ?? "9999-12-31";
  return x === y ? (a.card.title ?? "").localeCompare(b.card.title ?? "", "ko") : x < y ? -1 : 1;
}

function byTitle(a: SavedPlace, b: SavedPlace): number {
  return (a.card.title ?? "").localeCompare(b.card.title ?? "", "ko");
}

export function SavedList() {
  const saved = useSaved();

  if (saved === null) {
    return (
      <div className={styles.list} aria-busy="true">
        <PlaceCardSkeleton />
        <PlaceCardSkeleton />
      </div>
    );
  }

  if (saved.length === 0) {
    return (
      <div className={styles.list}>
        <div className={styles.empty}>
          <h2 className={styles.emptyTitle}>아직 저장한 곳이 없어요</h2>
          <p className={styles.emptyText}>목록이나 상세에서 책갈피 버튼을 누르면 여기에 모여요.</p>
          <Link href="/search" className={statusButton}>
            찾으러 가기
          </Link>
        </div>
      </div>
    );
  }

  const today = seoulToday();
  const permanent = (item: SavedPlace) => item.card.kind === "MUSEUM" || item.card.kind === "CULTURAL_SITE";
  const ended = (item: SavedPlace) => !permanent(item) && item.card.endDate !== null && item.card.endDate < today;
  const soon = saved.filter((item) => !permanent(item) && !ended(item)).sort(byEnd);
  const always = saved.filter(permanent).sort(byTitle);
  const done = saved.filter(ended).sort(byEnd);

  function clearEnded() {
    if (window.confirm(`끝난 것 ${done.length}곳을 저장에서 지울까요? 되돌릴 수 없어요.`)) {
      removeSaved(done.map((item) => item.card.id));
    }
  }

  return (
    <div className={styles.list}>
      {soon.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>곧 끝나는 것</h2>
          {soon.map((item) => (
            <PlaceCard key={item.card.id} card={item.card} today={today} />
          ))}
        </section>
      )}
      {always.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>늘 여는 곳</h2>
          {always.map((item) => (
            <PlaceCard key={item.card.id} card={item.card} today={today} />
          ))}
        </section>
      )}
      {done.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>끝난 것 {done.length}곳</h2>
            <button type="button" className={styles.clear} onClick={clearEnded}>
              끝난 것 지우기
            </button>
          </div>
          {done.map((item) => (
            <PlaceCard key={item.card.id} card={item.card} today={today} />
          ))}
        </section>
      )}
    </div>
  );
}
