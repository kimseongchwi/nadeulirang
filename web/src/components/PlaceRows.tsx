import Link from "next/link";
import type { Card } from "@/lib/api";
import { distanceText, knownFee, untilText, whereText } from "./PlaceCard";
import { SaveButton } from "./SaveButton";
import styles from "./PlaceRows.module.css";

/** 홈의 전시 구간: 한 카드 안의 짧은 줄 목록. 전시도 쓸 수 있는 사진이 없어 이름과 끝나는 날만 둔다. */
export function PlaceRows({ cards, today }: { cards: Card[]; today: string }) {
  return (
    <ul className={styles.rows}>
      {cards.map((card) => (
        <li key={card.id} className={styles.row}>
          <div className={styles.body}>
            <Link href={`/places/${card.id}`} className={styles.title}>
              {card.title ?? "이름 미확인"}
            </Link>
            <p className={styles.meta}>
              {untilText(card, today)} · {card.distanceMeters !== null && `여기서 ${distanceText(card.distanceMeters)} · `}
              {whereText(card)}
              {knownFee(card)}
            </p>
          </div>
          <SaveButton card={card} />
        </li>
      ))}
    </ul>
  );
}
