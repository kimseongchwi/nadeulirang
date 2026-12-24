import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { Card, Kind } from "@/lib/api";
import { dateRange, remainingBadge, shortDate } from "@/lib/dates";
import { SaveButton } from "./SaveButton";
import { Scene } from "./Scene";
import styles from "./PlaceCard.module.css";

/*
 * 목록 한 줄(새 시안의 목록): 64px 그림 칸, 이름(두 줄까지), '종류 · 지역', 끝나는 날과 꼬리표·요금.
 *
 * 선택: 축제·행사·전시는 요금을 모르면 '요금 미확인'이라고 적는다. 갈지 말지를 정하는 값이라서다.
 *       박물관·문화관광지는 아는 요금만 적는다. 거의 모두 미확인이라 같은 말만 되풀이돼서다. 모른다는 것은 상세가 알린다.
 *       일정·지역은 모르면 '미확인', 원천끼리 다르면 '출처마다 다름'으로 적는다.
 *       사진은 원천의 주소를 그대로 <img>로 보여 준다. Next.js의 이미지 최적화(next/image)는 사진을 줄여 서버에 저장하므로
 *       '사진 파일을 저장하거나 편집하지 않는다'는 규칙에 어긋나서 쓰지 않는다. 사진이 없으면 종류 그림(Scene)이다.
 *       끝난 행사는 흐리게 하고 '종료'를 단다. 목록에는 끝난 것이 오지 않고, 북마크 화면에서 쓰인다.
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

/**
 * 원천이 이름에 휴관이라고 적어 둔 곳인가('SOS박물관 / 휴관', '…산악박물관(휴관중)', 2026-12-24).
 * 그런 곳에 '상시 운영'을 달면 이름과 어긋난다. 언제까지 쉬는지는 원천이 알려 주지 않아 '휴관'이라고만 적는다.
 */
export function closedByName(title: string | null): boolean {
  return title !== null && /휴관/.test(title);
}

function whenText(card: Card): string {
  if (card.period === "PERMANENT") return closedByName(card.title) ? "휴관" : "상시 운영";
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
  // 원천이 '유료'라고만 한 곳은 금액 없이 그대로 적는다.
  if (card.feeStatus === "PAID") return "유료";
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
  // 둘째 단어가 시·군·구·읍·면일 때만 붙인다(세종은 '세종 국세청로'처럼 길 이름이 오기도 한다).
  const second = card.addr1?.trim().split(/\s+/)[1];
  const district = second && /[시군구읍면]$/.test(second) ? second : null;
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

/** 요금 꼬리. 확인된 '무료'만 초록 굵은 글자다. 요금 안내 글만 있으면 '요금은 상세에서', 축제·행사·전시는 그것도 없으면 '요금 미확인'이다. */
export function FeeTag({ card }: { card: Card }) {
  const fee = feeText(card);
  if (fee === "무료") return <span className={styles.free}>무료</span>;
  if (fee) return <span className={styles.fee}>{card.kind === "MUSEUM" && card.feeAmount !== null && !card.feeConflict ? `어른 ${fee}` : fee}</span>;
  // 요금이 문장으로만 있어 금액·무료를 확정하지 못한 곳은 '미확인'이 아니라 상세에서 그 글을 보라고 적는다.
  if (card.feeNoted) return <span className={styles.fee}>요금은 상세에서</span>;
  return card.period === "PERMANENT" ? null : <span className={styles.fee}>요금 미확인</span>;
}

/** 끝난 행사인가(끝난 날이 오늘보다 앞). */
export function isEnded(card: Card, today: string): boolean {
  return card.period !== "PERMANENT" && card.endDate !== null && card.endDate < today;
}

/** 그림이나 사진 한 칸. 사진이 있으면 사진, 없으면 종류 그림이다. */
export function Art({ card, className, pick }: { card: Card; className: string; pick?: number }) {
  return card.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- 사진을 저장·편집하지 않으려고 원천 주소를 그대로 쓴다
    <img src={card.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className={className} />
  ) : (
    <Scene kind={card.kind} id={card.id} className={className} pick={pick} />
  );
}

/** 목록 한 줄. PlaceList 안에 넣어 한 카드 안의 줄로 쓴다. */
export function PlaceCard({ card, today, pick }: { card: Card; today: string; pick?: number }) {
  const badge = remainingBadge(card.startDate, card.endDate, today);
  const ended = isEnded(card, today);
  const permanent = card.period === "PERMANENT";
  return (
    <article className={ended ? styles.ended : styles.card}>
      <Art card={card} className={styles.thumb} pick={pick} />
      <div className={styles.body}>
        <Link href={`/places/${card.id}`} className={styles.title}>
          <span>{card.title ?? "이름 미확인"}</span>
        </Link>
        {/* 거리는 잘리지 않게 따로 두고, 자리가 모자라면 아랫줄로 내려간다. */}
        <p className={styles.meta}>
          <span className={styles.metaWhere}>
            {KIND_NAMES[card.kind]} · {whereText(card)}
          </span>
          {card.distanceMeters !== null && <span className={styles.metaAway}>{awayText(card.distanceMeters)}</span>}
        </p>
        <div className={styles.line}>
          {permanent ? (
            closedByName(card.title) ? <span className={styles.endedTag}>휴관</span> : <span className={styles.always}>상시 운영</span>
          ) : (
            <span className={styles.when}>{ended ? `${whenText(card)}에 끝났어요` : untilText(card, today)}</span>
          )}
          {badge && !ended && <span className={styles.badge}>{badge}</span>}
          {ended ? <span className={styles.endedTag}>종료</span> : <FeeTag card={card} />}
          {card.stale && !permanent && !ended && <span className={styles.warn}>갱신 지연</span>}
        </div>
      </div>
      <div className={styles.save}>
        <SaveButton card={card} />
      </div>
    </article>
  );
}

/** 목록 줄을 담는 한 장의 카드. 줄 사이는 가는 선으로 나눈다. */
export function PlaceList({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <div className={styles.list} aria-busy={busy ? "true" : undefined}>
      {children}
    </div>
  );
}

/** 불러오는 동안 보여 주는 줄 모양 자리. */
export function PlaceCardSkeleton() {
  return (
    <div className={styles.card} aria-hidden="true">
      <div className={`${styles.thumb} ${styles.skeletonThumb}`} />
      <div className={styles.bones}>
        {[70, 50, 60].map((width) => (
          <span key={width} className={styles.bone} style={{ width: `${width}%` }} />
        ))}
      </div>
    </div>
  );
}
