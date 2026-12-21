import Link from "next/link";
import { MISSING, StatusCard, statusButton, statusButtonPlain } from "@/components/StatusCard";
import styles from "./not-found.module.css";

/* 없는 주소로 들어왔을 때(지워진 곳, 잘못된 번호). 목업 최종판 '상태 모음'의 '없는 곳' 카드다. */
export default function NotFound() {
  return (
    <main className={styles.page}>
      <StatusCard {...MISSING}>
        <Link href="/" className={statusButton}>
          홈으로
        </Link>
        <Link href="/search" className={statusButtonPlain}>
          검색으로
        </Link>
      </StatusCard>
    </main>
  );
}
