import type { CSSProperties } from "react";
import { PlaceCardSkeleton } from "./PlaceCard";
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

/** 홈 첫 구간의 가로 카드 자리(PlaceTile과 같은 232×164px). */
export function TileRowSkeleton() {
  return (
    <div className={styles.tileRow}>
      <span className={`${styles.bone} ${styles.tile}`} />
      <span className={`${styles.bone} ${styles.tile}`} />
    </div>
  );
}

/** 전시 줄 목록 자리(PlaceRows). */
export function RowsSkeleton() {
  return (
    <div className={styles.rows}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={styles.rowLines}>
          <Bone w="70%" h={18} />
          <Bone w="50%" h={13} />
        </div>
      ))}
    </div>
  );
}

/** 홈 구간 하나: 제목과 가로 카드·줄 목록·사진 격자 가운데 하나. */
export function HomeSectionSkeleton({ shape }: { shape: "tiles" | "rows" | "grid" }) {
  return (
    <section className={styles.section} aria-busy="true">
      <SectionHeadSkeleton />
      {shape === "tiles" ? (
        <TileRowSkeleton />
      ) : shape === "rows" ? (
        <RowsSkeleton />
      ) : (
        <div className={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} h={178} r={14} />
          ))}
        </div>
      )}
    </section>
  );
}

/** 홈 전체: 이름·인사말, 날짜·지역 셀렉트, 세 구간. */
export function HomeSkeleton() {
  return (
    <div className={styles.stack} aria-busy="true">
      <div className={styles.head}>
        <Bone w={56} h={15} />
        <Bone w="60%" h={28} />
      </div>
      <div className={styles.selects}>
        <span className={`${styles.bone} ${styles.select}`} />
        <span className={`${styles.bone} ${styles.select}`} />
      </div>
      <HomeSectionSkeleton shape="tiles" />
      <HomeSectionSkeleton shape="rows" />
      <HomeSectionSkeleton shape="grid" />
    </div>
  );
}

/** 목록 카드 셋(검색 결과, 내 주변). */
export function ListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className={styles.list} aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <PlaceCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** 검색 전체: 제목, 검색칸, 필터·셀렉트 줄, 결과 수, 카드. */
export function SearchSkeleton() {
  return (
    <div aria-busy="true">
      <div className={styles.searchHead}>
        <Bone w={64} h={28} />
        <span className={`${styles.bone} ${styles.field}`} />
        <div className={styles.chips}>
          <Bone w={44} h={36} r={999} />
          <Bone w={68} h={36} r={999} />
          <Bone w={68} h={36} r={999} />
          <Bone w={68} h={36} r={999} />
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

/** 상세: 사진, 종류·이름·지역, 꼬리표, 안내 한 칸, 이용 정보 카드. */
export function DetailSkeleton() {
  return (
    <main aria-busy="true">
      {/* 사진이 있는지는 받아야 안다. 없는 곳이 더 많아 버튼 한 줄 자리만 둔다. */}
      <div className={styles.bar}>
        <Bone w={24} h={24} r={8} />
        <Bone w={68} h={24} r={8} />
      </div>
      <div className={styles.detail}>
        <div className={styles.head}>
          <Bone w={44} h={12} />
          <Bone w="75%" h={28} />
          <Bone w="40%" h={16} />
        </div>
        <div className={styles.pills}>
          <Bone w={64} h={26} r={8} />
          <Bone w={72} h={26} r={8} />
        </div>
        <span className={`${styles.bone} ${styles.notice}`} />
        <Bone w={84} h={20} />
        <div className={styles.card}>
          {["70%", "55%", "80%", "45%"].map((w, i) => (
            <div key={i} className={styles.cardRow}>
              <Bone w={44} h={14} />
              <Bone w={w} h={16} />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
