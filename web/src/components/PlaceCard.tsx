import Link from "next/link";
import type { CSSProperties } from "react";
import type { Card, Kind } from "@/lib/api";
import { dateRange, remainingBadge, shortDate } from "@/lib/dates";
import { SaveButton } from "./SaveButton";
import styles from "./PlaceCard.module.css";

/*
 * 목록 카드 한 장(디자인 시스템의 카드, 목업 '홈').
 *
 * 선택: 요금은 아는 것만 적는다. 문화관광지처럼 모두 '요금 미확인'이면 카드마다 같은 말만 되풀이돼서다. 모른다는 것은 상세가 알린다.
 *       일정·지역은 갈 곳을 고르는 데 필요해 모르면 '미확인'으로 적고, 원천끼리 다르면 '출처마다 다름'으로 적는다.
 *       사진은 원천의 주소를 그대로 <img>로 보여 준다. Next.js의 이미지 최적화(next/image)는 사진을 줄여 서버에 저장하므로
 *       '사진 파일을 저장하거나 편집하지 않는다'는 규칙에 어긋나서 쓰지 않는다.
 *       오른쪽 위에 저장 버튼(SaveButton)이 있다. 이 부품은 서버·브라우저 어디서나 그려지고, 저장 버튼만 브라우저에서 움직인다.
 *       끝난 행사(끝난 날이 오늘보다 앞)에는 '종료'를 단다. 목록에는 끝난 것이 오지 않고, 북마크 화면에서 쓰인다.
 *       종류마다 색이 있다(목업 최종판). 종류 이름표 글자와, 사진이 없을 때의 칸(옅은 바탕에 종류 아이콘)이 그 색이다.
 *       사진 없는 칸에는 '사진이 없어요' 같은 문구를 두지 않는다.
 */

export const KIND_NAMES: Record<Kind, string> = {
  FESTIVAL: "축제",
  EVENT: "행사",
  EXHIBITION: "전시",
  MUSEUM: "박물관",
  CULTURAL_SITE: "문화관광지",
};

/** 사진이 없을 때 보여 주는 종류 아이콘(목업의 선 그림). */
export const KIND_ICONS: Record<Kind, string> = {
  FESTIVAL: "M5 21V4M5 4h11l-2 4 2 4H5",
  EVENT:
    "M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M8 3v4M16 3v4",
  EXHIBITION: "M4 4h16v16H4zM8 8h8v8H8z",
  MUSEUM: "M3 9l9-5 9 5M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18",
  CULTURAL_SITE: "M2 11c4 0 7-3 10-6 3 3 6 6 10 6M5 11v9h14v-9M10 20v-5h4v5",
};

/** 종류 색의 CSS 변수 이름 앞부분(globals.css의 --kind-…). */
export const KIND_TONES: Record<Kind, string> = {
  FESTIVAL: "festival",
  EVENT: "event",
  EXHIBITION: "exhibition",
  MUSEUM: "museum",
  CULTURAL_SITE: "site",
};

/** 종류 색을 style로 넘긴다. CSS 모듈은 --kind와 --kind-soft만 쓴다. */
export function kindStyle(kind: Kind): CSSProperties {
  const tone = KIND_TONES[kind];
  return { "--kind": `var(--kind-${tone})`, "--kind-soft": `var(--kind-${tone}-soft)` } as CSSProperties;
}

function whenText(card: Card): string {
  if (card.period === "PERMANENT") return "상시 운영";
  if (card.scheduleConflict) return "일정이 출처마다 다름";
  if (!card.startDate || !card.endDate) return "일정 미확인";
  return dateRange(card.startDate, card.endDate);
}

/** 요금 글자. 모르면 null이다. */
function feeText(card: Card): string | null {
  if (card.feeConflict) return "요금이 출처마다 다름";
  if (card.feeStatus === "FREE") return "무료";
  if (card.feeStatus === "PAID" && card.feeAmount !== null) {
    return `${card.feeAmount.toLocaleString("ko-KR")}원`;
  }
  return null;
}

/** 목록 카드 줄 끝에 덧붙이는 요금(" · 무료"). 모르면 적지 않고, 출처마다 다르면 그렇다고 적는다. */
export function feeTail(card: Card): string {
  const fee = feeText(card);
  return fee ? ` · ${fee}` : "";
}

/** 홈의 짧은 카드에 덧붙이는 요금. 확인된 것만 적고, 미확인·출처마다 다름은 상세에서 알린다. */
export function knownFee(card: Card): string {
  return card.feeConflict ? "" : feeTail(card);
}

/** 홈의 짧은 카드에 적는 일정. 이미 시작했으면 끝나는 날만 적는다("12.27 (일)까지"). */
export function untilText(card: Card, today: string): string {
  if (card.scheduleConflict) return "일정이 출처마다 다름";
  if (!card.startDate || !card.endDate) return "일정 미확인";
  return card.startDate > today ? dateRange(card.startDate, card.endDate) : `${shortDate(card.endDate)}까지`;
}

/** "경남 김해시". 시군구는 주소의 둘째 단어다. 지역을 못 맞춘 곳은 '지역 미확인'이다. */
export function whereText(card: Card): string {
  if (!card.regionName) return "지역 미확인";
  const district = card.addr1?.trim().split(/\s+/)[1];
  return district ? `${card.regionName} ${district}` : card.regionName;
}

/** "300m", "1.2km", "84km". 서버가 100m 단위로 준다(상세의 DistanceFromMe도 같은 단위로 맞춘다). */
function distanceText(meters: number): string {
  if (meters < 1000) return `${meters}m`;
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`;
}

/** "여기서 1.2km". 50m가 안 되면(반올림해 0m) "바로 근처"다. */
export function awayText(meters: number): string {
  return meters < 100 ? "바로 근처" : `여기서 ${distanceText(meters)}`;
}

export function PlaceCard({ card, today }: { card: Card; today: string }) {
  const badge = remainingBadge(card.startDate, card.endDate, today);
  const ended = card.period !== "PERMANENT" && card.endDate !== null && card.endDate < today;
  return (
    <article className={styles.card} style={kindStyle(card.kind)}>
      <div className={styles.thumb}>
        {card.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- 사진을 저장·편집하지 않으려고 원천 주소를 그대로 쓴다
          <img src={card.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={KIND_ICONS[card.kind]} />
          </svg>
        )}
      </div>
      <div className={styles.body}>
        <div className={styles.tags}>
          <span className={styles.kind}>{KIND_NAMES[card.kind]}</span>
          {badge && <span className={styles.badge}>{badge}</span>}
          {ended && <span className={styles.warn}>종료</span>}
          {card.stale && card.period !== "PERMANENT" && (
            <span className={styles.warn}>갱신 지연</span>
          )}
        </div>
        <Link href={`/places/${card.id}`} className={styles.title}>
          {card.title ?? "이름 미확인"}
        </Link>
        <p className={styles.meta}>{whenText(card)}</p>
        <p className={styles.meta}>
          {card.distanceMeters !== null && `${awayText(card.distanceMeters)} · `}
          {whereText(card)}
          {feeTail(card)}
        </p>
      </div>
      <div className={styles.save}>
        <SaveButton card={card} />
      </div>
    </article>
  );
}

/** 불러오는 동안 보여 주는 카드 모양 자리. */
export function PlaceCardSkeleton() {
  return (
    <div className={styles.card} aria-hidden="true">
      <div className={`${styles.thumb} ${styles.skeletonThumb}`} />
      <div className={styles.bones}>
        {[30, 80, 60, 50].map((width) => (
          <span key={width} className={styles.bone} style={{ width: `${width}%` }} />
        ))}
      </div>
    </div>
  );
}
