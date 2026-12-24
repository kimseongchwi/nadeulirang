import type { CSSProperties } from "react";
import { PlaceCardSkeleton, PlaceList } from "./PlaceCard";
import styles from "./Skeleton.module.css";

/*
 * 불러오는 동안의 자리(목업 최종판 '상태 모음'의 불러오는 중). 화면마다 실제 배치와 같은 크기의 막대를 그려,
 * 받은 뒤 같은 자리에 내용이 놓이고 화면이 밀리지 않게 한다.
 *
 * 선택: 막대는 --surface-2 한 색이고 천천히 밝아졌다 어두워진다. 움직임 줄이기를 켠 기기에서는 멈춘다.
 *       스크린 리더에는 막대를 읽히지 않고 aria-busy만 둔다.
 */

type BoneProps = { w?: number | string; h?: number; r?: number; style?: CSSProperties };

/** 막대 하나. 너비는 px 숫자나 '60%' 같은 글자다. */
export function Bone({ w = "100%", h = 14, r = 6, style }: BoneProps) {
  return <span className={styles.bone} style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

/** 구간 제목 한 줄(18px 제목 자리). */
export function SectionHeadSkeleton() {
  return (
    <div className={styles.sectionHead}>
      <Bone w={160} h={20} />
      <Bone w={64} h={14} />
    </div>
  );
}

/** 홈 첫 구간의 가로 그림 카드 자리(ArtCard wide와 같은 220px). */
function TileRowSkeleton() {
  return (
    <div className={styles.tileRow}>
      <span className={`${styles.bone} ${styles.tile}`} />
      <span className={`${styles.bone} ${styles.tile}`} />
    </div>
  );
}

/** 홈 구간 하나: 제목과 가로 카드 줄이나 두 칸 격자. */
export function HomeSectionSkeleton({ shape }: { shape: "tiles" | "grid" }) {
  return (
    <section className={styles.section} aria-busy="true">
      <SectionHeadSkeleton />
      {shape === "tiles" ? (
        <TileRowSkeleton />
      ) : (
        <div className={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} h={196} r={24} />
          ))}
        </div>
      )}
    </section>
  );
}

/** 홈 전체: 위쪽 풍경, 날짜·지역 버튼, 세 구간. */
export function HomeSkeleton() {
  return (
    <div aria-busy="true">
      <span className={`${styles.bone} ${styles.hero}`} />
      <div className={styles.homeBody}>
        <div className={styles.selects}>
          <span className={`${styles.bone} ${styles.select}`} />
          <span className={`${styles.bone} ${styles.select}`} />
        </div>
        <HomeSectionSkeleton shape="tiles" />
        <HomeSectionSkeleton shape="grid" />
        <HomeSectionSkeleton shape="grid" />
      </div>
    </div>
  );
}

/** 목록 카드 여섯(검색 결과). 휴대폰 화면 한 장을 채울 만큼이다. 셋이면 아래 절반이 비어 보였다. */
export function ListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className={styles.list}>
      <PlaceList busy>
        {Array.from({ length: count }, (_, i) => (
          <PlaceCardSkeleton key={i} />
        ))}
      </PlaceList>
    </div>
  );
}

/** 검색 전체: 제목, 검색칸, 필터·셀렉트 줄, 결과 수, 카드. */
export function SearchSkeleton() {
  return (
    <div aria-busy="true">
      <div className={styles.searchHead}>
        <Bone w={64} h={34} />
        <span className={`${styles.bone} ${styles.field}`} />
        <div className={styles.chips}>
          <Bone w={78} h={44} r={22} />
          <Bone w={78} h={44} r={22} />
          <Bone w={78} h={44} r={22} />
          <Bone w={78} h={44} r={22} />
        </div>
      </div>
      <div className={styles.countRow}>
        <Bone w={96} h={16} />
      </div>
      <ListSkeleton />
    </div>
  );
}

/** 결과 수 자리('결과 N곳'). */
export function CountSkeleton() {
  return <Bone w={96} h={16} style={{ verticalAlign: "middle" }} />;
}

/** 상세: 그림(사진) 자리, 종류·이름, 언제·어디·요금 칸, 소개. */
export function DetailSkeleton() {
  return (
    <main aria-busy="true">
      <span className={`${styles.bone} ${styles.detailHero}`} />
      <div className={styles.detail}>
        <div className={styles.head}>
          <Bone w={150} h={16} />
          <Bone w="70%" h={34} />
        </div>
        {["60%", "80%", "40%"].map((w, i) => (
          <div key={i} className={styles.card}>
            <Bone w={36} h={36} r={18} />
            <Bone w={w} h={18} />
          </div>
        ))}
        <Bone w={48} h={22} />
        <Bone w="100%" h={16} />
        <Bone w="90%" h={16} />
        <Bone w="60%" h={16} />
      </div>
    </main>
  );
}
