import Link from "next/link";
import type { Card } from "@/lib/api";
import { KIND_ICONS, kindStyle, whereText } from "./PlaceCard";
import { SaveButton } from "./SaveButton";
import styles from "./PlaceGrid.module.css";

/*
 * 홈의 '언제 가도 좋은 곳': 사진으로 고르는 두 칸 격자. 서버가 사진 있는 곳을 먼저 준다(sort=daily).
 *
 * 선택: 운영시간·요금은 대부분 모르는 값이라 여기서는 되풀이하지 않고 상세에서 알린다.
 *       사진 있는 곳이 모자란 지역에서는 목록 카드처럼 종류 색 칸에 아이콘을 둔다.
 */
export function PlaceGrid({ cards }: { cards: Card[] }) {
  return (
    <div className={styles.grid}>
      {cards.map((card) => (
        <article key={card.id} className={styles.cell} style={kindStyle(card.kind)}>
          <div className={styles.media}>
            {card.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- 사진을 저장·편집하지 않으려고 원천 주소를 그대로 쓴다
              <img src={card.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
            ) : (
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={KIND_ICONS[card.kind]} />
              </svg>
            )}
            <div className={styles.save}>
              <SaveButton card={card} floating="tile" />
            </div>
          </div>
          <div className={styles.body}>
            <Link href={`/places/${card.id}`} className={styles.title}>
              {card.title ?? "이름 미확인"}
            </Link>
            <p className={styles.meta}>{whereText(card)}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
