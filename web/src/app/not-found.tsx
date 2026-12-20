import Link from "next/link";
import styles from "./not-found.module.css";

/* 없는 주소로 들어왔을 때(지워진 곳, 잘못된 번호). 상태 화면 가운데 하나다. */
export default function NotFound() {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>찾는 곳이 없어요</h1>
      <p className={styles.note}>주소가 잘못되었거나, 더는 보여 드리지 않는 곳이에요.</p>
      <Link href="/" className={styles.home}>
        홈으로 가기
      </Link>
    </main>
  );
}
