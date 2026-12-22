import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { ThemePicker } from "@/components/Theme";
import styles from "../more.module.css";

/*
 * 화면 밝기(더보기 > 설정). 고르면 바로 바뀌고 이 기기에만 저장한다(lib/theme.ts).
 */

export const metadata: Metadata = { title: "화면 밝기 · 나들이랑" };

export default function ThemePage() {
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>화면 밝기</h1>
      </header>
      <div className={styles.sub}>
        <ThemePicker />
        <p className={styles.small}>고르면 바로 바뀌고, 이 기기에만 저장돼요. 글자 크기는 휴대폰 설정을 따라가요.</p>
      </div>
    </main>
  );
}
