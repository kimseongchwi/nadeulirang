import Link from "next/link";
import styles from "@/app/page.module.css";

/**
 * 구간 제목 한 줄(새 시안: 20px 굵게). 오른쪽의 '41곳 ›'은 조건이 걸린 검색 결과로 간다.
 * 홈(서버)과 내 주변(브라우저)이 함께 쓴다.
 */
export function SectionHead({ title, href, total }: { title: string; href: string | null; total: number | null }) {
  return (
    <div className={styles.sectionHead}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {href && total !== null && total > 0 && (
        <Link href={href} className={styles.more} aria-label={`${title} ${total.toLocaleString("ko-KR")}곳 모두 보기`}>
          {total.toLocaleString("ko-KR")}곳 ›
        </Link>
      )}
    </div>
  );
}
