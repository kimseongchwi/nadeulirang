import styles from "./ComingSoon.module.css";

/* 아직 만들지 않은 화면의 자리. 탭을 눌렀을 때 '없는 페이지'가 나오지 않게 한다. 화면을 만들면 지운다. */
export function ComingSoon({ title, note }: { title: string; note: string }) {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.note}>{note}</p>
    </main>
  );
}
