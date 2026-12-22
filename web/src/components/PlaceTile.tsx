import Link from "next/link";
import type { Card } from "@/lib/api";
import { remainingBadge } from "@/lib/dates";
import { KIND_NAMES, distanceText, kindStyle, knownFee, untilText, whereText } from "./PlaceCard";
import { SaveButton } from "./SaveButton";
import styles from "./PlaceTile.module.css";

/*
 * 홈 첫 구간(축제·행사)의 가로로 넘기는 카드. 종류 색 바탕에 이름을 크게 쓴다.
 *
 * 문제: 축제·행사는 쓸 수 있는 사진이 없다(TourAPI 사진이 모두 변경 금지인 제3유형이다, 2026-12-22 확인).
 *       사진 칸을 두면 아이콘만 있는 빈칸이 화면을 차지했다.
 * 선택: 사진 칸을 없애고 이름·끝나는 날·지역만 둔다. 요금은 확인된 것만 적는다.
 */
export function PlaceTile({ card, today }: { card: Card; today: string }) {
  const badge = remainingBadge(card.startDate, card.endDate, today);
  return (
    <article className={styles.tile} style={kindStyle(card.kind)}>
      <div className={styles.top}>
        <span className={styles.kind}>{KIND_NAMES[card.kind]}</span>
        {badge && <span className={styles.badge}>{badge}</span>}
        <div className={styles.save}>
          <SaveButton card={card} />
        </div>
      </div>
      <Link href={`/places/${card.id}`} className={styles.title}>
        <span>{card.title ?? "이름 미확인"}</span>
      </Link>
      <div>
        <p className={styles.meta}>{untilText(card, today)}</p>
        <p className={styles.meta}>
          {card.distanceMeters !== null && `여기서 ${distanceText(card.distanceMeters)} · `}
          {whereText(card)}
          {knownFee(card)}
        </p>
      </div>
    </article>
  );
}
