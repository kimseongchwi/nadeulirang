import Link from "next/link";
import type { ReactNode } from "react";
import type { Card } from "@/lib/api";
import { dateRange, remainingBadge } from "@/lib/dates";
import { KIND_ICONS, KIND_NAMES, feeText, kindStyle, whereText } from "./PlaceCard";
import { SaveButton } from "./SaveButton";
import styles from "./PlaceTile.module.css";

/*
 * 홈 첫 구간의 가로로 넘기는 큰 카드(목업 최종판 '홈'). 나머지 목록은 모두 PlaceCard다.
 *
 * 선택: 사진은 PlaceCard와 같이 원천 주소를 그대로 <img>로 보여 준다. 사진이 없으면 종류 색 칸에 큰 종류 아이콘이다.
 *       남은 기간 꼬리표는 사진 왼쪽 위, 북마크는 오른쪽 위 둥근 버튼이다.
 */
export function PlaceTile({ card, today }: { card: Card; today: string }) {
  const badge = remainingBadge(card.startDate, card.endDate, today);
  const when =
    card.scheduleConflict ? "일정이 출처마다 다름" : card.startDate && card.endDate ? dateRange(card.startDate, card.endDate) : "일정 미확인";
  return (
    <article className={styles.tile} style={kindStyle(card.kind)}>
      <div className={styles.media}>
        {card.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- 사진을 저장·편집하지 않으려고 원천 주소를 그대로 쓴다
          <img src={card.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={KIND_ICONS[card.kind]} />
          </svg>
        )}
        {badge && <span className={styles.badge}>{badge}</span>}
        <div className={styles.save}>
          <SaveButton card={card} floating="tile" />
        </div>
      </div>
      <div className={styles.body}>
        <span className={styles.kind}>{KIND_NAMES[card.kind]}</span>
        <Link href={`/places/${card.id}`} className={styles.title}>
          {card.title ?? "이름 미확인"}
        </Link>
        <p className={styles.meta}>{when}</p>
        <p className={styles.meta}>
          {whereText(card)} · {feeText(card)}
        </p>
      </div>
    </article>
  );
}

/** 가로 카드 줄. 화면 끝까지 넘기고, 다음 카드가 조금 보이게 한다. */
export function TileRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}
