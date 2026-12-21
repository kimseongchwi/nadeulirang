import Link from "next/link";
import styles from "@/app/page.module.css";

/**
 * 구간 제목 한 줄(목업 최종판: 모든 화면이 같은 모양, 18px 굵게). 오른쪽은 '128곳 전체 ›'로 검색 결과에 간다.
 * 홈(서버)과 내 주변(브라우저)이 함께 쓴다.
 */
export function SectionHead({ title, href, total }: { title: string; href: string | null; total: number | null }) {
  return (
    <div className={styles.sectionHead}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {href && total !== null && total > 0 && (
        <Link href={href} className={styles.more}>
          {total.toLocaleString("ko-KR")}곳 전체
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      )}
    </div>
  );
}
