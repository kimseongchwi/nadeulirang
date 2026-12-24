import Link from "next/link";
import type { Card } from "@/lib/api";
import { remainingBadge } from "@/lib/dates";
import { Art, FeeTag, KIND_NAMES, awayText, closedByName, untilText, whereText } from "./PlaceCard";
import styles from "./ArtCard.module.css";

/*
 * 홈의 그림 카드(새 시안): 위에 그림이나 사진, 아래에 이름(둥근 글꼴, 두 줄까지)·끝나는 날·지역·요금.
 * 축제·행사는 가로로 넘기는 줄(wide), 전시와 상시 운영하는 곳은 두 칸 격자에 쓴다.
 *
 * 선택: 카드 전체가 상세로 가는 링크 하나다. 북마크 버튼은 두지 않는다(목록 줄과 상세에 있다).
 *       상시 운영하는 곳은 날짜 대신 '상시 운영' 꼬리표를 달고, 지역 앞에 종류를 적는다.
 */
export function ArtCard({ card, today, wide = false, pick }: { card: Card; today: string; wide?: boolean; pick?: number }) {
  const badge = remainingBadge(card.startDate, card.endDate, today);
  const permanent = card.period === "PERMANENT";
  return (
    <Link href={`/places/${card.id}`} className={wide ? styles.wide : styles.card}>
      <Art card={card} className={styles.art} pick={pick} />
      <div className={styles.body}>
        <p className={`${styles.title} title-font`}>{card.title ?? "이름 미확인"}</p>
        {permanent ? (
          <p className={styles.tags}>
            <span className={closedByName(card.title) ? styles.closed : styles.always}>{closedByName(card.title) ? "휴관" : "상시 운영"}</span>
          </p>
        ) : (
          <p className={styles.when}>
            {untilText(card, today)}
            {badge && ` · ${badge}`}
          </p>
        )}
        <p className={styles.where}>
          {permanent && `${KIND_NAMES[card.kind]} · `}
          {whereText(card)}
          {card.distanceMeters !== null && ` · ${awayText(card.distanceMeters)}`}
        </p>
        <p className={styles.fee}>
          <FeeTag card={card} />
        </p>
      </div>
    </Link>
  );
}
