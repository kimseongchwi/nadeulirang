import type { Metadata } from "next";
import { SavedList } from "@/components/SavedList";
import styles from "./page.module.css";

/*
 * 저장(목업 '저장'). 저장한 곳은 이 기기에만 있어서 목록은 브라우저에서 그린다(SavedList). 서버는 제목과 안내만 그린다.
 */

export const metadata: Metadata = { title: "저장한 곳 · 나들이랑" };

export default function SavedPage() {
  return (
    <main>
      <header className={styles.head}>
        <h1 className={styles.title}>저장한 곳</h1>
        <p className={styles.note}>이 기기에만 저장돼요. 앱을 지우면 함께 사라져요.</p>
      </header>
      <SavedList />
    </main>
  );
}
